import { useEffect, useState } from 'react';
import { Header, ActiveTab } from './components/Header';
import { ConnectionBar } from './components/ConnectionBar';
import { WorkflowStudio } from './components/WorkflowStudio';
import { CatalogHistory } from './components/CatalogHistory';
import { IntegrationDocs } from './components/IntegrationDocs';
import { CatalogEntry } from './types/etsy';

const GAS_URL_STORAGE_KEY = 'etsy_studio_gas_url';
const HISTORY_STORAGE_KEY = 'etsy_studio_catalog_history';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(true);
  const [gasUrl, setGasUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(GAS_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [history, setHistory] = useState<CatalogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CatalogEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const handleSaveGasUrl = (url: string) => {
    setGasUrl(url);
    try {
      if (url) {
        localStorage.setItem(GAS_URL_STORAGE_KEY, url);
      } else {
        localStorage.removeItem(GAS_URL_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleRecordHistory = (entry: CatalogEntry) => {
    setHistory((prev) => [entry, ...prev].slice(0, 50));
  };

  const handleUpdateEntry = (id: string, patch: Partial<CatalogEntry>) => {
    setHistory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleDeleteEntry = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        historyCount={history.length}
        isSettingsOpen={isSettingsOpen}
        onToggleSettings={() => setIsSettingsOpen((prev) => !prev)}
      />

      {isSettingsOpen && (
        <ConnectionBar
          gasUrl={gasUrl}
          onSaveGasUrl={handleSaveGasUrl}
          onOpenIntegrationCode={() => setActiveTab('code')}
        />
      )}

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-6 py-8">
        {activeTab === 'studio' && (
          <WorkflowStudio
            gasUrl={gasUrl}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onRecordHistory={handleRecordHistory}
          />
        )}

        {activeTab === 'history' && (
          <CatalogHistory
            entries={history}
            gasUrl={gasUrl}
            onUpdateEntry={handleUpdateEntry}
            onDeleteEntry={handleDeleteEntry}
            onOpenStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'code' && <IntegrationDocs />}
      </main>
    </div>
  );
}
