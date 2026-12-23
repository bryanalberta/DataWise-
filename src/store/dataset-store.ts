import { create } from 'zustand';
import { AnalysisRecommendation, Dataset, DataType, RecipeStep } from '../types';

export type ChartRequest = NonNullable<AnalysisRecommendation['chartConfigSuggestion']>;

/** Where the active dataset came from, so it can be read again with other settings. */
export interface ImportSource {
  file: File;
  sheet: string;
  delimiter: string;
  sample: boolean;
}

interface DatasetState {
  // --- Data States ---
  activeDataset: Dataset | null;
  datasetPreview: readonly Record<string, unknown>[]; // Baris pratinjau FND-03
  dataQualityStats: import('../types').DataQualitySummary | null;
  descriptiveStats: import('../types').DescriptiveStatisticsSummary | null;
  datasetIntelligence: import('../types').DatasetIntelligenceResult | null;
  activeRecipe: readonly RecipeStep[]; // Riwayat Recipe FNC-04

  // --- Async Operation States ---
  isProcessing: boolean;
  currentTaskId: string | null;
  processingMessage: string | null;
  error: string | null;

  // --- Workspace UI States ---
  /** File queued from outside the dropzone (sample datasets, command palette). */
  pendingImport: File | null;
  /** A chart suggested on another page; the chart page opens with it once. */
  chartRequest: ChartRequest | null;
  importSource: ImportSource | null;
  commandPaletteOpen: boolean;

  // --- Actions ---
  setDataset: (dataset: Dataset, preview?: readonly Record<string, unknown>[]) => void;
  requestImport: (file: File) => void;
  setImportSource: (source: ImportSource | null) => void;
  requestChart: (request: ChartRequest | null) => void;
  consumePendingImport: () => File | null;
  setCommandPaletteOpen: (open: boolean) => void;
  clearDataset: () => void;
  
  // Status management
  startProcessing: (taskId: string, message: string) => void;
  stopProcessing: () => void;
  setError: (error: string) => void;
  clearError: () => void;
  overrideColumnType: (columnId: string, newType: DataType) => void;
  setDataQualityStats: (stats: import('../types').DataQualitySummary | null) => void;
  setDescriptiveStats: (stats: import('../types').DescriptiveStatisticsSummary | null) => void;
  setDatasetIntelligence: (intelligence: import('../types').DatasetIntelligenceResult | null) => void;
  setRecipeSteps: (steps: readonly RecipeStep[]) => void;
  updateActiveDatasetAfterCleaning: (
    updatedDataset: Dataset,
    preview?: readonly Record<string, unknown>[],
    recipe?: readonly RecipeStep[]
  ) => void;
}

export const useDatasetStore = create<DatasetState>((set, get) => ({
  activeDataset: null,
  datasetPreview: [],
  dataQualityStats: null,
  descriptiveStats: null,
  datasetIntelligence: null,
  activeRecipe: [],

  isProcessing: false,
  currentTaskId: null,
  processingMessage: null,
  error: null,

  pendingImport: null,
  chartRequest: null,
  importSource: null,
  commandPaletteOpen: false,
  requestChart: (chartRequest) => set({ chartRequest }),
  setImportSource: (importSource) => set({ importSource }),

  requestImport: (file) => set(() => ({ pendingImport: file, error: null })),

  consumePendingImport: () => {
    const file = get().pendingImport;
    if (file) set(() => ({ pendingImport: null }));
    return file;
  },

  setCommandPaletteOpen: (open) => set(() => ({ commandPaletteOpen: open })),

  setDataset: (dataset, preview = []) => 
    set(() => ({ 
      activeDataset: dataset, 
      datasetPreview: preview,
      dataQualityStats: null, // Reset stats when loading new dataset
      descriptiveStats: null, // Reset descriptive stats when loading new dataset
      datasetIntelligence: null, // Reset intelligence when loading new dataset
      activeRecipe: [], // Reset recipe on new dataset
      error: null 
    })),
    
  clearDataset: () => 
    set(() => ({ 
      activeDataset: null, 
      datasetPreview: [],
      dataQualityStats: null,
      descriptiveStats: null,
      datasetIntelligence: null,
      activeRecipe: [],
      error: null,
      isProcessing: false,
      currentTaskId: null,
      processingMessage: null
    })),

  startProcessing: (taskId, message) =>
    set(() => ({
      isProcessing: true,
      currentTaskId: taskId,
      processingMessage: message,
      error: null
    })),

  stopProcessing: () =>
    set(() => ({
      isProcessing: false,
      currentTaskId: null,
      processingMessage: null
    })),

  setError: (error) =>
    set(() => ({
      error,
      isProcessing: false,
      currentTaskId: null,
      processingMessage: null
    })),

  clearError: () =>
    set(() => ({
      error: null
    })),

  overrideColumnType: (columnId: string, newType: DataType) =>
    set((state) => {
      if (!state.activeDataset) return state;

      const updatedColumns = state.activeDataset.columns.map((col) => {
        if (col.id === columnId) {
          let originalType = col.originalType;
          if (!originalType) {
            originalType = col.type; // Save the inferred type before changing
          }

          if (newType === originalType) {
            return {
              ...col,
              type: newType,
              originalType: undefined
            };
          }

          return {
            ...col,
            type: newType,
            originalType
          };
        }
        return col;
      });

      return {
        activeDataset: {
          ...state.activeDataset,
          columns: updatedColumns
        },
        descriptiveStats: null,
        datasetIntelligence: null
      };
    }),
    
  setDataQualityStats: (stats) => 
    set(() => ({ dataQualityStats: stats })),

  setDescriptiveStats: (stats) =>
    set(() => ({ descriptiveStats: stats })),

  setDatasetIntelligence: (intelligence) =>
    set(() => ({ datasetIntelligence: intelligence })),

  setRecipeSteps: (steps) =>
    set(() => ({ activeRecipe: steps })),

  updateActiveDatasetAfterCleaning: (updatedDataset, preview, recipe) =>
    set((state) => ({
      activeDataset: updatedDataset,
      datasetPreview: preview ?? state.datasetPreview,
      activeRecipe: recipe ?? state.activeRecipe,
      dataQualityStats: null, // Reset data quality to recalculate on active dataset
      descriptiveStats: null, // Reset descriptive stats to recalculate on active dataset
      datasetIntelligence: null, // Reset intelligence to recalculate on cleaned dataset
      error: null
    }))
}));
