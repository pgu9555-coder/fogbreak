export type MapId = "ascent" | "haven" | "bind" | "sunset";
export type Side = "ATK" | "DEF";
export type ScoutMode = "opponent" | "self";

export interface ScoutDataset {
  meta: {
    generatedAt: string;
    dataSource: "GRID_TELEMETRY" | "BENCHMARK_PREVIEW";
    gridMatchesAnalyzed: number;
    gridRoundsAnalyzed: number;
    tournaments: string[];
    maps: Record<MapId, MapAsset>;
  };
  teams: Record<string, TeamScoutProfile>;
}

export interface MapAsset {
  id: MapId;
  name: string;
  minimapUrl: string;
  zones: Array<{
    id: string;
    label: string;
    center: [number, number];
    radius: number;
  }>;
}

export interface TeamScoutProfile {
  teamId: string;
  name: string;
  shortName: string;
  mode: ScoutMode;
  primaryAwper: {
    playerId: string;
    handle: string;
    primaryAgents: string[];
  };
  vetoOverview: Array<{
    mapId: MapId;
    pickRate: number;
    banRate: number;
    winRate: number;
    matches: number;
    tag: "PERMABAN" | "COMFORT" | "PUNISH" | "NEUTRAL";
  }>;
  maps: Record<MapId, MapTacticalBundle>;
}

export interface MapTacticalBundle {
  coreComps: Array<{
    agents: string[];
    pickShare: number;
    winRate: number;
    rounds: number;
  }>;
  opSummary: {
    opRoundRate: number;
    defOpRate: number;
    atkOpRate: number;
    openingKillRate: number;
    isolatedOpDeathRate: number;
    avgUtilitySyncLagSec: number;
    firstContactSecAvg: number;
    hotspots: Array<{
      zoneId: string;
      side: Side;
      u: number;
      v: number;
      sightYawRad: number;
      sightSpreadRad: number;
      frequency: number;
      killRate: number;
      isolatedDeaths: number;
      sampleRounds: number;
    }>;
  };
  econOpModel: {
    backtest: {
      accuracy: number;
      precision: number;
      recall: number;
      brierScore: number;
      evalRounds: number;
    };
    buckets: Array<{
      stateId: "FULL_BUY_SAVED" | "FULL_BUY_FRESH" | "HERO_OP_FORCE" | "POST_PISTOL" | "LOW_ECON";
      label: string;
      predictedProb: number;
      actualRate: number;
      sampleRounds: number;
    }>;
  };
  rules: Array<{
    id: string;
    severity: "HIGH" | "MEDIUM";
    condition: string;
    action: string;
    counter: string;
    confidence: number;
    baselineRate: number;
    supportRounds: number;
    totalMatchedRounds: number;
    highlightZoneId: string;
    triggerUtilities: UtilityCast[];
    evidence: EvidenceRef[];
  }>;
  fogDrills: Array<{
    id: string;
    title: string;
    side: Side;
    econState: string;
    opProbPrior: number;
    visibleSignals: {
      summaryTags: string[];
      utilities: UtilityCast[];
      revealedEnemies: Array<{ agent: string; u: number; v: number; tSec: number }>;
    };
    reveal: {
      actualZoneId: string;
      opPath: Array<{ tSec: number; u: number; v: number }>;
      finalSight: { u: number; v: number; yawRad: number; spreadRad: number };
      modelZoneProbs: Record<string, number>;
      takeaway: string;
      evidence: EvidenceRef;
    };
  }>;
  breakSlices: Array<{
    id: string;
    targetZoneId: string;
    title: string;
    championTeam: string;
    anchorEventLabel: string;
    windowSec: [number, number];
    deltaMetrics: {
      syncLagCurrentSec: number;
      syncLagChampionSec: number;
      tradeDistCurrentM: number;
      tradeDistChampionM: number;
      counterCostCredits: number;
    };
    currentTeamPaths: Array<{
      role: "ENTRY" | "SUPPORT";
      agent: string;
      points: Array<{ tSec: number; u: number; v: number }>;
    }>;
    ghostCorridor: {
      successRate: number;
      sampleClips: number;
      utilities: UtilityCast[];
      playerPaths: Array<{
        role: "ENTRY" | "INITIATOR" | "CONTROLLER";
        agent: string;
        points: Array<{ tSec: number; u: number; v: number }>;
      }>;
    };
    opReactionPath: Array<{
      tSec: number;
      u: number;
      v: number;
      status: "HOLD" | "DISPLACED" | "KILLED";
    }>;
    pocketCard: {
      trigger: string;
      counterExec: string;
      fallback: string;
      evidence: EvidenceRef[];
    };
  }>;
}

export interface UtilityCast {
  agent: string;
  ability: string;
  tSec: number;
  from: [number, number];
  to: [number, number];
  kind: "FLASH" | "RECON" | "SMOKE" | "CLEAR";
}

export interface EvidenceRef {
  seriesId: string;
  matchLabel: string;
  round: number;
  clock: string;
}
