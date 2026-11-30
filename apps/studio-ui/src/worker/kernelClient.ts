import type { CadDocumentTab, EvaluatedBodyMesh } from '../types/cad';
import type { WorkerRequest, WorkerResponse } from './cadKernel.worker';

class CadKernelClient {
  private worker: Worker | null = null;
  private seq = 1;
  private pending = new Map<
    number,
    { resolve: (res: WorkerResponse) => void; reject: (err: Error) => void }
  >();

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./cadKernel.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        const msg = ev.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.type === 'error') {
          entry.reject(new Error(msg.error));
        } else {
          entry.resolve(msg);
        }
      };
      this.worker.onerror = (err) => {
        console.error('[confid.cad Kernel Worker Error]', err);
      };
    }
    return this.worker;
  }

  private call(
    req:
      | { type: 'eval'; doc: CadDocumentTab }
      | { type: 'export'; format: 'step' | 'stl'; doc: CadDocumentTab }
  ): Promise<WorkerResponse> {
    const id = this.seq++;
    const full: WorkerRequest = { ...req, id };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.getWorker().postMessage(full);
    });
  }

  async evaluate(doc: CadDocumentTab): Promise<{
    meshes: EvaluatedBodyMesh[];
    featureErrors: Record<string, string>;
    evalMs: number;
  }> {
    const res = await this.call({ type: 'eval', doc });
    if (res.type !== 'eval_ok') throw new Error('Unexpected kernel response');
    return {
      meshes: res.meshes,
      featureErrors: res.featureErrors,
      evalMs: res.evalMs,
    };
  }

  async exportFile(
    doc: CadDocumentTab,
    format: 'step' | 'stl'
  ): Promise<{ bytes: ArrayBuffer; mime: string; ext: string }> {
    const res = await this.call({ type: 'export', doc, format });
    if (res.type !== 'export_ok') throw new Error('Unexpected export response');
    return { bytes: res.bytes, mime: res.mime, ext: res.ext };
  }
}

export const cadKernel = new CadKernelClient();
