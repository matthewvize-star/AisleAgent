export type ModelRole = 'detector' | 'embedding';

export interface ModelLicense {
  name: string;
  url: string;
  /** Applies to the selected artifact, not merely its source repository. */
  verifiedForArtifact: boolean;
}

export interface ModelMetadata {
  id: string;
  name: string;
  role: ModelRole;
  capabilities: readonly string[];
  license: ModelLicense;
  availability: 'available' | 'unavailable';
  unavailableReason?: string;
}

export interface ModelRuntime<Input = unknown, Output = unknown> {
  run(input: Input): Promise<Output>;
}

interface ModelEntry {
  metadata: ModelMetadata;
  runtime?: ModelRuntime;
}

function copyMetadata(metadata: ModelMetadata): ModelMetadata {
  return { ...metadata, capabilities: [...metadata.capabilities], license: { ...metadata.license } };
}

/** Metadata and runtime are replaced together so an old runtime cannot serve new metadata. */
export class ModelRegistry {
  private readonly entries = new Map<string, ModelEntry>();

  register<Input = unknown, Output = unknown>(metadata: ModelMetadata, runtime?: ModelRuntime<Input, Output>): void {
    if (!metadata.id.trim() || !metadata.name.trim() || !metadata.license.name.trim() || !metadata.license.url.trim()) {
      throw new Error('Model ID, name and license details are required');
    }
    if (metadata.availability === 'available' && (!runtime || !metadata.license.verifiedForArtifact)) {
      throw new Error('An available model needs a runtime and an artifact-verified license');
    }
    if (metadata.availability === 'unavailable' && !metadata.unavailableReason?.trim()) {
      throw new Error('Unavailable models require a reason');
    }
    this.entries.set(metadata.id, {
      metadata: copyMetadata(metadata),
      runtime: runtime && { run: (input) => runtime.run(input as Input) },
    });
  }

  get(id: string): ModelMetadata | undefined {
    const entry = this.entries.get(id);
    return entry && copyMetadata(entry.metadata);
  }

  list(): ModelMetadata[] {
    return Array.from(this.entries.values(), ({ metadata }) => copyMetadata(metadata));
  }

  remove(id: string): boolean {
    return this.entries.delete(id);
  }

  async run<Input, Output>(id: string, input: Input): Promise<Output> {
    const entry = this.entries.get(id);
    if (!entry || entry.metadata.availability !== 'available' || !entry.runtime) {
      throw new Error(`Model ${id} is unavailable`);
    }
    return await entry.runtime.run(input) as Output;
  }
}

/** Candidates only: source licenses do not establish the terms of any particular weights. */
export function createModelRegistry(): ModelRegistry {
  const registry = new ModelRegistry();
  const candidates: ModelMetadata[] = [
    {
      id: 'yolo-world-s', name: 'YOLO-World-S', role: 'detector',
      capabilities: ['open-vocabulary detection'],
      license: { name: 'Artifact license not verified; upstream repository GPL-3.0', url: 'https://github.com/AILab-CVC/YOLO-World/blob/master/LICENSE', verifiedForArtifact: false },
      availability: 'unavailable', unavailableReason: 'No verified artifact or runtime installed. Ultralytics implementations are AGPL-3.0 unless separately licensed.',
    },
    {
      id: 'clip-embedding', name: 'CLIP-compatible embedding model', role: 'embedding',
      capabilities: ['image and text embeddings'],
      license: { name: 'No artifact selected', url: 'https://github.com/apple/ml-mobileclip/blob/main/LICENSE_MODELS', verifiedForArtifact: false },
      availability: 'unavailable', unavailableReason: 'No suitably licensed artifact or runtime selected; Apple MobileCLIP weights restrict product development.',
    },
    {
      id: 'siglip-base-patch16-224', name: 'Google SigLIP Base Patch16 224', role: 'embedding',
      capabilities: ['image and text embeddings'],
      license: { name: 'Apache-2.0', url: 'https://huggingface.co/google/siglip-base-patch16-224', verifiedForArtifact: true },
      availability: 'unavailable', unavailableReason: 'The model card identifies Apache-2.0 weights, but Android TFLite conversion, preprocessing and runtime performance are not validated.',
    },
    {
      id: 'owl-vit-base-patch32', name: 'Google OWL-ViT Base Patch32', role: 'detector',
      capabilities: ['open-vocabulary detection'],
      license: { name: 'Apache-2.0', url: 'https://github.com/google-research/scenic/tree/main/scenic/projects/owl_vit', verifiedForArtifact: true },
      availability: 'unavailable', unavailableReason: 'The model code and checkpoints are Apache-2.0, but no Android TFLite artifact or runtime is installed.',
    },
    ...(['yolox', 'rt-detr'] as const).map((id): ModelMetadata => ({
      id, name: id === 'yolox' ? 'YOLOX' : 'RT-DETR', role: 'detector',
      capabilities: ['fixed-vocabulary detection'],
      license: {
        name: 'Artifact license not verified; upstream repository Apache-2.0',
        url: id === 'yolox' ? 'https://github.com/Megvii-BaseDetection/YOLOX/blob/main/LICENSE' : 'https://github.com/lyuwenyu/RT-DETR/blob/main/LICENSE',
        verifiedForArtifact: false,
      },
      availability: 'unavailable', unavailableReason: 'No verified artifact or runtime installed; fixed-vocabulary detection is not open-vocabulary detection.',
    })),
  ];
  for (const candidate of candidates) registry.register(candidate);
  return registry;
}
