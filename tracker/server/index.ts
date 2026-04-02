import express, { Request, Response } from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import { WebhookReceiver } from 'livekit-server-sdk';
import fs from 'fs';
import path from 'path';

const app = express();
const prisma = new PrismaClient();
const receiver = new WebhookReceiver(
  process.env.LIVEKIT_API_KEY || 'devkey',
  process.env.LIVEKIT_API_SECRET || 'secret'
);

app.use(cors());

// Webhook requires raw text parser
app.post('/api/webhook/livekit', express.text({ type: '*/*' }), async (req: Request, res: Response) => {
  try {
    const bodyText = req.body;
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({ error: 'Missing authorization header' });
    }

    const event = await receiver.receive(bodyText, authHeader, false, 120);

    console.log(`[WEBHOOK RAW] Event received: ${event.event}`);

    try {
      fs.appendFileSync('./webhook_debug_v2.log', JSON.stringify(event) + '\n');
    } catch (e) {}

    let phoneNumber = null;
    let isSipParticipant = false;

    if (event.participant) {
      console.log(`[WEBHOOK RAW] Participant Identity: ${event.participant.identity}, Kind: ${event.participant.kind}`);

      if (
        event.participant.kind === 3 ||
        String(event.participant.kind) === "SIP" ||
        String(event.participant.identity).startsWith("+")
      ) {
        isSipParticipant = true;
        phoneNumber = String(event.participant.identity);
      }
    }

    if (event.event === 'room_started' && event.room) {
      await prisma.callLog.create({
        data: {
          roomName: event.room.name,
          status: 'IN_PROGRESS',
          startTime: new Date(Number(event.room.creationTime) * 1000),
        },
      });
      console.log(`[WEBHOOK] Room started: ${event.room.name}`);
    } else if (event.event === 'participant_joined' && event.room && event.participant) {
      if (isSipParticipant && phoneNumber) {
        await prisma.callLog.upsert({
          where: { roomName: event.room.name },
          update: {
            startTime: new Date(),
            ...(phoneNumber ? { phoneNumber } : {}),
          },
          create: {
            roomName: event.room.name,
            status: 'IN_PROGRESS',
            startTime: new Date(),
            ...(phoneNumber ? { phoneNumber } : {}),
          },
        });
        console.log(`[WEBHOOK] User ${phoneNumber} dialing setup. Setup latency ignored.`);
      }
    } else if (event.event === 'participant_left' && event.room && event.participant) {
      if (isSipParticipant && phoneNumber) {
        const existing = await prisma.callLog.findUnique({ where: { roomName: event.room.name } });
        if (existing && !existing.durationSeconds) {
          const endTime = new Date();
          let rawDuration = Math.max(0, Math.floor((endTime.getTime() - existing.startTime.getTime()) / 1000));
          const durationSeconds = Math.max(0, rawDuration - 5);

          await prisma.callLog.update({
            where: { roomName: event.room.name },
            data: {
              endTime,
              durationSeconds,
              ...(phoneNumber ? { phoneNumber } : {}),
            },
          });
          console.log(`[WEBHOOK] User ${phoneNumber} hung up! True talk time recorded: ${durationSeconds}s`);
        }
      }
    } else if (event.event === 'room_finished' && event.room) {
      const existing = await prisma.callLog.findUnique({
        where: { roomName: event.room.name },
      });

      const endTime = new Date();
      let durationSeconds = 0;
      if (existing) {
        if (existing.durationSeconds) {
          durationSeconds = existing.durationSeconds;
        } else {
          durationSeconds = Math.max(0, Math.floor((endTime.getTime() - existing.startTime.getTime()) / 1000));
        }
      }

      await prisma.callLog.upsert({
        where: { roomName: event.room.name },
        update: {
          endTime: existing?.endTime || endTime,
          durationSeconds,
          status: 'COMPLETED',
        },
        create: {
          roomName: event.room.name,
          status: 'COMPLETED',
          startTime: new Date(Number(event.room.creationTime) * 1000),
          endTime,
          durationSeconds,
        },
      });
      console.log(`[WEBHOOK] Room finished: ${event.room.name}. Logged duration: ${durationSeconds}s`);
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error(`[WEBHOOK ERROR]`, error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Metrics endpoint
app.get('/api/metrics', async (req: Request, res: Response) => {
  try {
    const totalCalls = await prisma.callLog.count();

    const activeCalls = await prisma.callLog.count({
      where: { status: 'IN_PROGRESS' },
    });

    const completedCalls = await prisma.callLog.aggregate({
      _sum: { durationSeconds: true },
      where: { status: 'COMPLETED' },
    });

    const totalDurationMinutes = Math.floor((completedCalls._sum.durationSeconds || 0) / 60);

    const recentLogs = await prisma.callLog.findMany({
      orderBy: { startTime: 'desc' },
      take: 20,
    });

    return res.json({
      totalCalls,
      activeCalls,
      totalDurationMinutes,
      recentLogs,
    });
  } catch (error) {
    console.error('[METRICS ERROR]', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Serve frontend static files
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const staticPath = path.join(__dirname, '../dist');
if (fs.existsSync(staticPath)) {
  app.use(express.static(staticPath));
  app.use((req: Request, res: Response, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(staticPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
