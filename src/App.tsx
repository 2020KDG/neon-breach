import { useCallback, useEffect, useRef, useState } from 'react';
import { AchievementsDialog } from './components/AchievementsDialog';
import { ArenaView } from './components/ArenaView';
import { RunSummaryModal } from './components/RunSummaryModal';
import { SettingsDialog } from './components/SettingsDialog';
import { SkillTreeView } from './components/SkillTreeView';
import { TitleScreen } from './components/TitleScreen';
import { ToastStack } from './components/ToastStack';
import { VictoryScreen } from './components/VictoryScreen';
import { evaluateAchievements } from './game/achievements';
import { audio } from './game/audio';
import { getBitToCoreCost, getCoreToQuantumCost } from './game/engine';
import { formatNumber } from './game/format';
import { glowCache } from './game/glowCache';
import {
  exportSaveCode,
  importSaveCode,
  loadSave,
  persistSave,
  resetSave,
} from './game/save';
import {
  SKILL_MAP,
  computeStats,
  getSkillCost,
  isNodeUnlockable,
} from './game/skills';
import {
  AchievementDef,
  BgmTheme,
  BossId,
  GameSpeed,
  RunSummary,
  SaveState,
  ScreenMode,
  Settings,
  ToastMessage,
} from './game/types';

export function App() {
  const [save, setSave] = useState<SaveState>(() => loadSave());
  const [screen, setScreen] = useState<ScreenMode>('TITLE');
  const [activeBossRun, setActiveBossRun] = useState<BossId | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);

  const toastSeqRef = useRef(0);
  const toastTimersRef = useRef<number[]>([]);
  const latestSettingsRef = useRef<Settings>(save.settings);

  useEffect(() => {
    latestSettingsRef.current = save.settings;
  }, [save.settings]);

  const pushToast = useCallback(
    (title: string, subtitle: string, tone: ToastMessage['tone'] = 'cyan') => {
      const id = `toast-${++toastSeqRef.current}`;
      setToasts((prev) => [...prev.slice(-4), { id, title, subtitle, tone }]);
      const timerId = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
      toastTimersRef.current.push(timerId);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    return () => {
      for (const timerId of toastTimersRef.current) {
        window.clearTimeout(timerId);
      }
      toastTimersRef.current = [];
    };
  }, []);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const handleUnlock = () => {
      audio.unlock();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // Live sync audio volume/mute, BGM theme & glow quality
  useEffect(() => {
    audio.setSfxVolume(save.settings.sfxVolume);
    audio.setSfxMuted(save.settings.sfxMuted);
  }, [save.settings.sfxVolume, save.settings.sfxMuted]);

  useEffect(() => {
    audio.setBgmVolume(save.settings.bgmVolume);
    audio.setBgmMuted(save.settings.bgmMuted);
  }, [save.settings.bgmVolume, save.settings.bgmMuted]);

  useEffect(() => {
    const theme: BgmTheme =
      screen === 'ARENA' ? (activeBossRun !== null ? 'boss' : 'arena') : 'tree';
    audio.setBgmTheme(theme);
  }, [screen, activeBossRun]);

  useEffect(() => {
    glowCache.setQuality(save.settings.glowQuality);
  }, [save.settings.glowQuality]);

  const queueAchievementToasts = useCallback(
    (unlocked: AchievementDef[]) => {
      for (const ach of unlocked) {
        pushToast(`업적 달성: ${ach.name}`, ach.bonusText, 'green');
      }
    },
    [pushToast]
  );

  const handleStartOrContinue = useCallback(() => {
    audio.unlock();
    if (save.stats.totalRuns === 0) {
      setActiveBossRun(null);
      setScreen('ARENA');
    } else {
      setScreen('TREE');
    }
  }, [save.stats.totalRuns]);

  const handleNewGame = useCallback(() => {
    audio.unlock();
    const fresh = resetSave();
    latestSettingsRef.current = fresh.settings;
    setSave(fresh);
    setActiveBossRun(null);
    setScreen('ARENA');
    pushToast('새 게임 시작', 'v3.0 신규 밸런스로 Run 1 침투를 시작합니다.', 'cyan');
  }, [pushToast]);

  const handleEnterTree = useCallback(() => {
    audio.unlock();
    setScreen('TREE');
  }, []);

  const handleStartNormalRun = useCallback(() => {
    audio.unlock();
    setActiveBossRun(null);
    setScreen('ARENA');
  }, []);

  const handleStartBossRun = useCallback((bossId: BossId) => {
    audio.unlock();
    setActiveBossRun(bossId);
    setScreen('ARENA');
  }, []);

  const handleStartOverclockRun = useCallback(() => {
    audio.unlock();
    setActiveBossRun(null);
    setScreen('ARENA');
  }, []);

  const handleRunComplete = useCallback(
    (result: {
      summary: RunSummary;
      updatedSave: SaveState;
      newlyUnlockedAchievements: AchievementDef[];
      firstTimeMainframeClear: boolean;
    }) => {
      setSave((prev) => {
        const next: SaveState = {
          ...result.updatedSave,
          settings: prev.settings,
        };
        persistSave(next);
        return next;
      });
      queueAchievementToasts(result.newlyUnlockedAchievements);

      if (result.summary.overclockTierAdvanced) {
        pushToast(
          `OVERCLOCK OC ${result.summary.overclockLevel} 돌파!`,
          '다음 오버클럭 어센션 티어가 개방되었습니다.',
          'omega'
        );
      }

      if (result.firstTimeMainframeClear === true) {
        setScreen('VICTORY');
      } else if (latestSettingsRef.current.autoShowSummary) {
        setScreen('SUMMARY');
      } else {
        setScreen('TREE');
      }
    },
    [pushToast, queueAchievementToasts]
  );

  const handleBuySkill = useCallback(
    (skillId: string, buyMax: boolean) => {
      audio.unlock();
      const node = SKILL_MAP[skillId];
      if (!node) return;

      const currentLevel = save.skillLevels[skillId] ?? 0;
      if (currentLevel >= node.maxLevel) {
        audio.playError();
        return;
      }

      if (!isNodeUnlockable(node, save.skillLevels, save.defeatedBosses)) {
        audio.playError();
        return;
      }

      let nextLevel = currentLevel;
      let available = save.resources[node.currency];
      let spent = 0;

      if (buyMax) {
        while (nextLevel < node.maxLevel) {
          const cost = getSkillCost(node, nextLevel);
          if (!Number.isFinite(cost) || available < cost) break;
          available -= cost;
          spent += cost;
          nextLevel++;
        }
      } else {
        const cost = getSkillCost(node, nextLevel);
        if (Number.isFinite(cost) && available >= cost) {
          available -= cost;
          spent += cost;
          nextLevel++;
        }
      }

      if (nextLevel === currentLevel) {
        audio.playError();
        return;
      }

      const updatedSave: SaveState = {
        ...save,
        resources: {
          ...save.resources,
          [node.currency]: available,
        },
        skillLevels: {
          ...save.skillLevels,
          [skillId]: nextLevel,
        },
        unlockedAchievements: [...save.unlockedAchievements],
      };

      const newlyUnlocked = evaluateAchievements(updatedSave);
      persistSave(updatedSave);
      setSave(updatedSave);
      audio.playUpgrade(node.tier);
      queueAchievementToasts(newlyUnlocked);

      if (buyMax && nextLevel - currentLevel > 1) {
        pushToast(
          `${node.name} +${nextLevel - currentLevel} 강화`,
          `Lv.${nextLevel} 달성 (소비 ${formatNumber(spent)} ${node.currency.toUpperCase()})`,
          'cyan'
        );
      }
    },
    [save, pushToast, queueAchievementToasts]
  );

  const handleConvertResource = useCallback(
    (kind: 'bit_to_core' | 'core_to_quantum', amount: number) => {
      audio.unlock();
      if (amount <= 0) return;

      const stats = computeStats(
        save.skillLevels,
        save.defeatedBosses,
        save.unlockedAchievements,
        save.endlessOverclockLevel
      );

      if (kind === 'bit_to_core') {
        if (!stats.bitToCoreUnlocked) {
          audio.playError();
          return;
        }
        const unitCost = getBitToCoreCost(stats.converterEfficiency);
        const count = Math.min(amount, Math.floor(save.resources.bit / Math.max(1, unitCost)));
        if (count <= 0) {
          audio.playError();
          return;
        }

        const updatedSave: SaveState = {
          ...save,
          resources: {
            ...save.resources,
            bit: save.resources.bit - count * unitCost,
            core: save.resources.core + count,
          },
          stats: {
            ...save.stats,
            totalCoreEarned: save.stats.totalCoreEarned + count,
          },
          unlockedAchievements: [...save.unlockedAchievements],
        };

        const newlyUnlocked = evaluateAchievements(updatedSave);
        persistSave(updatedSave);
        setSave(updatedSave);
        audio.playUpgrade(2);
        pushToast('자원 변환 완료', `${formatNumber(count * unitCost)} BIT → +${count} CORE`, 'amber');
        queueAchievementToasts(newlyUnlocked);
      } else {
        if (!stats.coreToQuantumUnlocked) {
          audio.playError();
          return;
        }
        const unitCost = getCoreToQuantumCost(stats.converterEfficiency);
        const count = Math.min(amount, Math.floor(save.resources.core / Math.max(1, unitCost)));
        if (count <= 0) {
          audio.playError();
          return;
        }

        const updatedSave: SaveState = {
          ...save,
          resources: {
            ...save.resources,
            core: save.resources.core - count * unitCost,
            quantum: save.resources.quantum + count,
          },
          stats: {
            ...save.stats,
            totalQuantumEarned: save.stats.totalQuantumEarned + count,
          },
          unlockedAchievements: [...save.unlockedAchievements],
        };

        const newlyUnlocked = evaluateAchievements(updatedSave);
        persistSave(updatedSave);
        setSave(updatedSave);
        audio.playUpgrade(3);
        pushToast(
          '자원 변환 완료',
          `${formatNumber(count * unitCost)} CORE → +${count} QUANTUM`,
          'violet'
        );
        queueAchievementToasts(newlyUnlocked);
      }
    },
    [save, pushToast, queueAchievementToasts]
  );

  const handleSetOverclockLevel = useCallback(
    (level: number) => {
      const maxAllowed = Math.max(1, save.maxOverclockCleared + 1);
      const clamped = Math.max(0, Math.min(maxAllowed, Math.floor(level)));
      const updatedSave: SaveState = {
        ...save,
        endlessOverclockLevel: clamped,
      };
      persistSave(updatedSave);
      setSave(updatedSave);
    },
    [save]
  );

  const handleToggleAutopilot = useCallback(() => {
    if (!save.defeatedBosses.includes('mainframe')) return;
    setSave((prev) => {
      const next: SaveState = {
        ...prev,
        autopilotEnabled: !prev.autopilotEnabled,
      };
      persistSave(next);
      return next;
    });
  }, [save.defeatedBosses]);

  const handleToggleAutoLoop = useCallback(() => {
    if (!save.defeatedBosses.includes('mainframe')) return;
    setSave((prev) => {
      const next: SaveState = {
        ...prev,
        autoLoopEnabled: !prev.autoLoopEnabled,
      };
      persistSave(next);
      return next;
    });
  }, [save.defeatedBosses]);

  const handleEnterEndlessOverclock = useCallback(() => {
    audio.unlock();
    const nextLevel = Math.max(1, save.endlessOverclockLevel);
    const updatedSave: SaveState = {
      ...save,
      endlessOverclockLevel: nextLevel,
      autopilotEnabled: true,
    };
    persistSave(updatedSave);
    setSave(updatedSave);
    setActiveBossRun(null);
    setScreen('ARENA');
  }, [save]);

  const handleUpdateSettings = useCallback((patch: Partial<Settings>) => {
    latestSettingsRef.current = {
      ...latestSettingsRef.current,
      ...patch,
    };
    setSave((prev) => {
      const mainframeDefeated = prev.defeatedBosses.includes('mainframe');
      const nextSettings: Settings = {
        ...prev.settings,
        ...patch,
      };
      if (!mainframeDefeated) {
        nextSettings.gameSpeed = 1;
      }
      latestSettingsRef.current = nextSettings;
      const updated: SaveState = {
        ...prev,
        settings: nextSettings,
      };
      persistSave(updated);
      return updated;
    });
  }, []);

  const handleSetGameSpeed = useCallback((speed: GameSpeed) => {
    setSave((prev) => {
      if (!prev.defeatedBosses.includes('mainframe')) return prev;
      const nextSettings: Settings = {
        ...prev.settings,
        gameSpeed: speed,
      };
      latestSettingsRef.current = nextSettings;
      const updated: SaveState = {
        ...prev,
        settings: nextSettings,
      };
      persistSave(updated);
      return updated;
    });
  }, []);

  const handleCycleGameSpeed = useCallback(() => {
    setSave((prev) => {
      if (!prev.defeatedBosses.includes('mainframe')) return prev;
      const cur = prev.settings.gameSpeed;
      const nextSpeed: GameSpeed = cur === 1 ? 2 : cur === 2 ? 4 : 1;
      const nextSettings: Settings = {
        ...prev.settings,
        gameSpeed: nextSpeed,
      };
      latestSettingsRef.current = nextSettings;
      const updated: SaveState = {
        ...prev,
        settings: nextSettings,
      };
      persistSave(updated);
      return updated;
    });
  }, []);

  const handleExportSave = useCallback(() => exportSaveCode(save), [save]);

  const handleImportSave = useCallback(
    (code: string): boolean => {
      const imported = importSaveCode(code);
      if (!imported) return false;
      const newlyUnlocked = evaluateAchievements(imported);
      persistSave(imported);
      setSave(imported);
      setActiveBossRun(null);
      if (screen === 'ARENA') {
        setScreen('TREE');
      }
      pushToast('세이브 복구 완료', '데이터가 성공적으로 적용되었습니다.', 'cyan');
      queueAchievementToasts(newlyUnlocked);
      return true;
    },
    [screen, pushToast, queueAchievementToasts]
  );

  const handleResetSave = useCallback(() => {
    const fresh = resetSave();
    latestSettingsRef.current = fresh.settings;
    setSave(fresh);
    setActiveBossRun(null);
    setSettingsOpen(false);
    setScreen('TITLE');
    pushToast('데이터 초기화', '새로운 침투 프로토콜이 준비되었습니다.', 'crimson');
  }, [pushToast]);

  const isModalOpen = settingsOpen || achievementsOpen;
  const hasExistingSave =
    save.stats.totalRuns > 0 ||
    save.resources.bit > 0 ||
    save.defeatedBosses.length > 0 ||
    Object.keys(save.skillLevels).length > 1 ||
    (save.skillLevels.root_breach ?? 1) > 1;

  return (
    <div className="nb-shell">
      {screen !== 'ARENA' && <div className="nb-grid-bg" aria-hidden="true" />}

      {screen === 'TITLE' && (
        <TitleScreen
          hasExistingSave={hasExistingSave}
          save={save}
          onStartOrContinue={handleStartOrContinue}
          onNewGame={handleNewGame}
          onEnterTree={handleEnterTree}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAchievements={() => setAchievementsOpen(true)}
        />
      )}

      {screen === 'ARENA' && (
        <ArenaView
          save={save}
          bossId={activeBossRun ?? undefined}
          paused={isModalOpen}
          onRunComplete={handleRunComplete}
          onToggleAutopilot={handleToggleAutopilot}
          onToggleAutoLoop={handleToggleAutoLoop}
          onCycleGameSpeed={handleCycleGameSpeed}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {screen === 'SUMMARY' && save.lastRun && (
        <RunSummaryModal
          summary={save.lastRun}
          autoLoopEnabled={save.autoLoopEnabled}
          onCancelAutoLoop={handleToggleAutoLoop}
          onRetryRun={() => {
            audio.unlock();
            setScreen('ARENA');
          }}
          onOpenTree={() => setScreen('TREE')}
        />
      )}

      {screen === 'TREE' && (
        <SkillTreeView
          save={save}
          onBuySkill={handleBuySkill}
          onConvertResource={handleConvertResource}
          onSetOverclockLevel={handleSetOverclockLevel}
          onSetGameSpeed={handleSetGameSpeed}
          onToggleAutopilot={handleToggleAutopilot}
          onToggleAutoLoop={handleToggleAutoLoop}
          onStartNormalRun={handleStartNormalRun}
          onStartBossRun={handleStartBossRun}
          onStartOverclockRun={handleStartOverclockRun}
          onOpenSummary={() => {
            if (save.lastRun) setScreen('SUMMARY');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAchievements={() => setAchievementsOpen(true)}
          onOpenVictory={() => setScreen('VICTORY')}
        />
      )}

      {screen === 'VICTORY' && (
        <VictoryScreen
          save={save}
          onEnterEndlessOverclock={handleEnterEndlessOverclock}
          onReturnToTree={() => setScreen('TREE')}
        />
      )}

      <SettingsDialog
        open={settingsOpen}
        settings={save.settings}
        save={save}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onExportSave={handleExportSave}
        onImportSave={handleImportSave}
        onResetSave={handleResetSave}
      />

      <AchievementsDialog
        open={achievementsOpen}
        save={save}
        onClose={() => setAchievementsOpen(false)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
