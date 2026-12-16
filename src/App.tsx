import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { LandingPage } from './components/LandingPage';
import { MigrationView } from './components/MigrationView';
import { Navbar } from './components/Navbar';
import { ObligationsView } from './components/ObligationsView';
import { RepositoryView } from './components/RepositoryView';
import { WorkbenchView } from './components/WorkbenchView';
import { WormholePortal } from './components/WormholePortal';
import type {
  ContractRecord,
  ObligationItem,
  ObligationStatus,
  PlaybookConfig,
  RouteView,
  SampleContract,
} from './types/clm';

export function App() {
  const [enteredPortal, setEnteredPortal] = useState(false);
  const [view, setView] = useState<RouteView>('landing');
  const [samples, setSamples] = useState<SampleContract[]>([]);
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const [activeContractId, setActiveContractId] = useState<string>('');
  const [obligations, setObligations] = useState<ObligationItem[]>([]);
  const [playbook, setPlaybook] = useState<PlaybookConfig | null>(null);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4200);
  };

  const refreshObligations = useCallback(async () => {
    try {
      const obs = await api.getObligations();
      setObligations(obs);
    } catch {
      // ignore initial race
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [samp, cList, pb, obs] = await Promise.all([
          api.getSamples(),
          api.getContracts(),
          api.getPlaybook(),
          api.getObligations(),
        ]);
        setSamples(samp);
        setContracts(cList);
        if (cList.length > 0) setActiveContractId(cList[0].id);
        setPlaybook(pb);
        setObligations(obs);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load workspace state');
      }
    })();
  }, []);

  const handleNavigate = (nextView: RouteView, sectionId?: string) => {
    setView(nextView);
    if (nextView === 'landing' && sectionId) {
      requestAnimationFrame(() => {
        if (sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleLaunchSample = async (sample: SampleContract) => {
    setRunningPipeline(true);
    try {
      const created = await api.runPipeline({
        title: sample.title,
        text: sample.text,
        docTypeOverride: sample.docType,
      });
      setContracts((prev) => [created, ...prev]);
      setActiveContractId(created.id);
      setView('workbench');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await refreshObligations();
      notify(`Loaded "${created.title}" into your guided workspace.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to execute pipeline');
    } finally {
      setRunningPipeline(false);
    }
  };

  const handleContractUpdated = (updated: ContractRecord) => {
    setContracts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    refreshObligations();
  };

  const handleContractCreated = (created: ContractRecord) => {
    setContracts((prev) =>
      prev.some((c) => c.id === created.id) ? prev : [created, ...prev]
    );
    setActiveContractId(created.id);
    refreshObligations();
    notify(`Processed "${created.title}"`);
  };

  const handleDeleteContract = async (id: string) => {
    try {
      await api.deleteContract(id);
      setContracts((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (activeContractId === id) {
          setActiveContractId(next[0]?.id || '');
        }
        return next;
      });
      refreshObligations();
      notify('Contract removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleToggleObligation = async (
    contractId: string,
    obId: string,
    status: ObligationStatus
  ) => {
    try {
      const updated = await api.updateObligation(contractId, obId, status);
      handleContractUpdated(updated);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update reminder');
    }
  };

  const activeContract =
    contracts.find((c) => c.id === activeContractId) || contracts[0] || null;

  if (!enteredPortal) {
    return (
      <WormholePortal
        onEnter={() => {
          setEnteredPortal(true);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
      />
    );
  }

  return (
    <div className="app-frame app-warp-in">
      <div className="film-grain-fixed" aria-hidden="true" />

      <Navbar activeView={view} onNavigate={handleNavigate} />

      {view === 'landing' && (
        <LandingPage
          samples={samples}
          runningPipeline={runningPipeline}
          onLaunchSample={handleLaunchSample}
          onNavigate={handleNavigate}
          onReplayPortal={() => setEnteredPortal(false)}
        />
      )}

      {view === 'workbench' && (
        <WorkbenchView
          contracts={contracts}
          activeContract={activeContract}
          samples={samples}
          playbook={playbook}
          runningPipeline={runningPipeline}
          onSelectContract={(id) => setActiveContractId(id)}
          onContractUpdated={handleContractUpdated}
          onContractCreated={handleContractCreated}
          onPlaybookUpdated={(next) => {
            setPlaybook(next);
            notify('Rules updated and contract re-scored.');
          }}
          onNavigate={handleNavigate}
        />
      )}

      {view === 'repository' && (
        <RepositoryView
          contracts={contracts}
          onContractUpdated={handleContractUpdated}
          onDeleteContract={handleDeleteContract}
          onGoToWorkbench={() => setView('workbench')}
        />
      )}

      {view === 'obligations' && (
        <ObligationsView
          obligations={obligations}
          contracts={contracts}
          onToggleStatus={handleToggleObligation}
        />
      )}

      {view === 'migration' && (
        <MigrationView
          contracts={contracts}
          onContractCreated={handleContractCreated}
          onNavigate={handleNavigate}
        />
      )}

      {toast && (
        <div role="status" aria-live="polite" className="ciq-toast">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
