import useSWR from "swr";
import { Phone, Clock, Activity, Loader2 } from "lucide-react";

// SWR fetcher
const fetcher = (url: string) => fetch(url).then((res) => res.json());

export default function Dashboard() {
  const { data, error, isLoading } = useSWR("/api/metrics", fetcher, {
    refreshInterval: 3000, // Real-time polling every 3 seconds
  });

  if (error) return <div className="text-red-500 p-8 text-center bg-black min-h-screen">Failed to load metrics</div>;

  return (
    <main className="max-w-6xl mx-auto p-6 md:p-12 relative min-h-screen">
      {/* Decorative Orbs */}
      <div className="absolute top-10 left-10 w-64 h-64 bg-indigo-600/20 rounded-full blur-3xl -z-10 animate-pulse"></div>
      <div className="absolute top-40 right-20 w-80 h-80 bg-fuchsia-600/10 rounded-full blur-3xl -z-10 animate-pulse delay-1000"></div>

      <header className="mb-10 flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h1 className="text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-neutral-400">
            LiveKit Calling Agent
          </h1>
          <p className="text-neutral-400 mt-2 flex items-center space-x-2">
            <span>Tracking active and completed automated calls.</span>
          </p>
        </div>
        <div className="flex items-center space-x-2 text-sm font-medium bg-white/5 px-4 py-2 rounded-full border border-white/10 shadow-xl backdrop-blur-md relative overflow-hidden group hover:bg-white/10 transition cursor-default">
           <div className={`w-2 h-2 rounded-full ${isLoading ? 'bg-yellow-400' : 'bg-emerald-400'} ${!isLoading && 'shadow-[0_0_8px_rgba(52,211,113,0.8)] animate-pulse'}`} />
           <span className="text-white/80">{isLoading ? "Connecting..." : "Live Data Connected"}</span>
        </div>
      </header>
      
      {isLoading && !data ? (
        <div className="flex justify-center items-center h-64 text-white/50">
          <Loader2 className="animate-spin w-8 h-8" />
        </div>
      ) : (
        <>
          {/* Metrics Grid */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
            <MetricCard 
              title="Total Calls" 
              value={data?.totalCalls || 0} 
              icon={<Phone className="w-5 h-5 text-indigo-400" />}
            />
            <MetricCard 
              title="Total Duration (Mins)" 
              value={data?.totalDurationMinutes || 0} 
              icon={<Clock className="w-5 h-5 text-fuchsia-400" />}
            />
            <MetricCard 
              title="Active Calls" 
              value={data?.activeCalls || 0} 
              icon={<Activity className="w-5 h-5 text-emerald-400" />}
            />
          </section>

          {/* Table Details */}
          <section className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-2xl overflow-x-auto">
             <h2 className="text-xl font-semibold text-white/90 mb-6 flex items-center">
                Recent Logs
             </h2>
             <table className="w-full text-left text-sm whitespace-nowrap">
               <thead className="text-neutral-400 border-b border-white/10">
                 <tr>
                   <th className="pb-4 font-normal">User Number</th>
                   <th className="pb-4 font-normal">Date</th>
                   <th className="pb-4 font-normal">Time Started</th>
                   <th className="pb-4 font-normal">Duration</th>
                   <th className="pb-4 font-normal">Status</th>
                 </tr>
               </thead>
               <tbody className="divide-y divide-white/5">
                 {data?.recentLogs?.map((log: any) => (
                   <tr key={log.id} className="hover:bg-white/5 transition-colors group">
                     <td className="py-4 font-mono text-xs text-neutral-300">{log.phoneNumber || log.roomName}</td>
                     <td className="py-4 text-neutral-300">{new Date(log.startTime).toLocaleDateString()}</td>
                     <td className="py-4 text-neutral-300">{new Date(log.startTime).toLocaleTimeString()}</td>
                     <td className="py-4 text-neutral-300">
                       {log.durationSeconds !== null 
                          ? `${Math.floor(log.durationSeconds / 60)}m ${log.durationSeconds % 60}s` 
                          : '-'}
                     </td>
                     <td className="py-4">
                       <span className={`px-2 py-1 rounded-full text-xs font-medium border inline-block ${
                          log.status === "COMPLETED" 
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse'
                       }`}>
                         {log.status === "COMPLETED" ? "Completed" : "In Progress"}
                       </span>
                     </td>
                   </tr>
                 ))}
                 {data?.recentLogs?.length === 0 && (
                   <tr>
                     <td colSpan={5} className="py-8 text-center text-neutral-500">
                       Waiting for webhooks... No calls logged yet.
                     </td>
                   </tr>
                 )}
               </tbody>
             </table>
          </section>
        </>
      )}
    </main>
  );
}

function MetricCard({ title, value, icon }: { title: string, value: number | string, icon: React.ReactNode }) {
  return (
    <div className="bg-white/5 border border-white/10 p-6 rounded-2xl shadow-xl backdrop-blur-md hover:bg-white/10 hover:-translate-y-1 hover:border-white/20 transition-all duration-300 group">
      <div className="flex justify-between items-start mb-4">
         <h3 className="text-neutral-400 text-sm font-medium">{title}</h3>
         <div className="p-2 bg-white/5 rounded-lg group-hover:scale-110 transition-transform">
           {icon}
         </div>
      </div>
      <p className="text-4xl font-semibold tracking-tight text-white">{value}</p>
    </div>
  );
}
