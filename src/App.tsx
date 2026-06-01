import React, { useEffect, useState } from 'react';
import { Bot, Settings, MessageSquare, Megaphone, CheckCircle2, XCircle, Terminal } from 'lucide-react';

interface HealthStatus {
  status: string;
  botActive: boolean;
}

export default function App() {
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setStatus(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch status", err);
        setLoading(false);
      });

    // Poll logs every 2 seconds
    const interval = setInterval(() => {
      fetch('/api/logs')
        .then(res => res.json())
        .then(data => setLogs(data))
        .catch(() => {});
    }, 2000);
    
    // Initial fetch
    fetch('/api/logs')
      .then(res => res.json())
      .then(data => setLogs(data))
      .catch(() => {});

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans p-6 md:p-12">
      <div className="max-w-3xl mx-auto space-y-8">
        
        {/* Header */}
        <header className="flex items-center space-x-4 border-b border-gray-200 pb-6">
          <div className="p-3 bg-blue-600 rounded-xl">
            <Bot className="w-8 h-8 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Auto Translate Bot</h1>
            <p className="text-gray-500 mt-1">Seamless free English translations for Telegram PMs and Channels</p>
          </div>
        </header>

        {/* Status Cards */}
        <section className="space-y-4">
          <StatusCard 
            title="Telegram Bot Token" 
            active={status?.botActive} 
            loading={loading}
            icon={<Bot className="w-5 h-5" />}
          />
        </section>

        {/* Live Logs */}
        <section className="bg-gray-900 rounded-2xl shadow-sm border border-gray-800 p-6 space-y-4 text-gray-100">
          <div className="flex items-center space-x-3 mb-2 text-gray-300 border-b border-gray-800 pb-4">
            <Terminal className="w-5 h-5" />
            <h2 className="text-lg font-semibold">Live Server Logs</h2>
          </div>
          <div className="font-mono text-xs md:text-sm space-y-1.5 h-48 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-gray-500 italic">Waiting for bot activity...</p>
            ) : (
              logs.map((log, i) => (
                <div key={i} className="py-0.5 border-b border-gray-800/50 last:border-0 opacity-90 break-words">
                  {log}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Setup Guide */}
        <section className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-6">
          <div className="flex items-center space-x-3 mb-4">
            <Settings className="w-6 h-6 text-gray-400" />
            <h2 className="text-xl font-semibold">How to set up your bot</h2>
          </div>
          
          <ol className="space-y-6">
             <Step 
               number={1} 
               title="Configure Environment Secrets" 
               description="Open the 'Settings' panel in AI Studio. Add your TELEGRAM_BOT_TOKEN (from BotFather)."
             />
             <Step 
               number={2} 
               title="In Private Messages" 
               icon={<MessageSquare className="w-5 h-5 text-blue-500" />}
               description="Simply send a message or forward an image with a caption in any language. The bot will automatically reply with the English translation."
             />
             <Step 
               number={3} 
               title="In Channels" 
               icon={<Megaphone className="w-5 h-5 text-blue-500" />}
               description="Add your bot as an Administrator to your channel with the 'Edit Messages' permission. It will silently update and translate all new posts by editing the caption."
             />
             <Step 
               number={4} 
               title="Exclude Words" 
               icon={<Settings className="w-5 h-5 text-blue-500" />}
               description="Use /add_exclude <word> in your bot PMs to prevent specific phrases (like links or handles) from being translated. View your exclusions with /list_exclude."
             />
          </ol>
        </section>

      </div>
    </div>
  );
}

function StatusCard({ title, active, loading, icon }: { title: string, active?: boolean, loading: boolean, icon: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex items-center justify-between">
      <div className="flex items-center space-x-3">
        <div className="text-gray-400">{icon}</div>
        <h3 className="font-medium">{title}</h3>
      </div>
      <div>
        {loading ? (
          <div className="w-5 h-5 border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin" />
        ) : active ? (
          <div className="flex items-center space-x-1.5 text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full text-sm font-medium">
            <CheckCircle2 className="w-4 h-4" />
            <span>Active</span>
          </div>
        ) : (
          <div className="flex items-center space-x-1.5 text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full text-sm font-medium">
            <XCircle className="w-4 h-4" />
            <span>Missing</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Step({ number, title, description, icon }: { number: number, title: string, description: string, icon?: React.ReactNode }) {
  return (
    <li className="flex space-x-4">
      <div className="flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-blue-100 text-blue-600 font-bold text-sm">
        {number}
      </div>
      <div>
        <h4 className="font-medium flex items-center space-x-2">
          <span>{title}</span>
          {icon && <span className="opacity-80">{icon}</span>}
        </h4>
        <p className="text-gray-600 mt-1 text-sm leading-relaxed">{description}</p>
      </div>
    </li>
  );
}
