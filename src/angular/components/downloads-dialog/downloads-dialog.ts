/**
 * @fileoverview The Downloads window: paste or drop a link and it downloads.
 *
 * Unlike the Open URL window, nothing is asked per link. Pressing Cmd/Ctrl+V
 * anywhere in the window, or dropping a link onto it, queues a download that
 * uses the download settings (folder, format and quality), and adds a row
 * that follows the download through to the saved file. Downloaded files are
 * only saved, never played.
 *
 * Downloads run in the media server, so this window can be closed while they
 * run; on opening it lists them again.
 *
 * @module app/components/downloads-dialog
 */

import {Component, ChangeDetectionStrategy, HostListener, inject, signal, computed, effect, untracked, type OnInit, type OnDestroy, type EffectRef, type WritableSignal, type Signal} from '@angular/core';
import {ElectronService, type DownloadJob, type DownloadUpdate} from '../../services/electron.service';
import {DependencyService, type InstallProgress} from '../../services/dependency.service';
import {SettingsService, DOWNLOAD_QUALITY_OPTIONS, type DownloadQuality} from '../../services/settings.service';

/** Matches each http(s) link in pasted or dropped text. */
const LINK_PATTERN: RegExp = /https?:\/\/[^\s<>"']+/gi;

/** Punctuation that ends a sentence around a link rather than belonging to it. */
const TRAILING_PUNCTUATION: RegExp = /[.,;:!?)\]}]+$/;

/**
 * Pulls the http(s) links out of pasted or dropped text, without duplicates.
 *
 * @param text - Text from the clipboard or a drop
 * @returns The links, in the order they appear
 */
export function extractLinks(text: string): string[] {
  const links: string[] = (text.match(LINK_PATTERN) ?? []).map((link: string): string => link.replace(TRAILING_PUNCTUATION, ''));
  return [...new Set(links)];
}

/**
 * Standalone window view listing downloads started by pasting or dropping
 * links.
 *
 * Rendered by the Root component in its own BrowserWindow (?window=downloads),
 * opened from File > Download.
 */
@Component({
  selector: 'app-downloads-dialog',
  templateUrl: './downloads-dialog.html',
  styleUrl: './downloads-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DownloadsDialog implements OnInit, OnDestroy {
  // ==========================================================================
  // Dependencies
  // ==========================================================================

  private readonly electron: ElectronService = inject(ElectronService);
  private readonly deps: DependencyService = inject(DependencyService);
  private readonly settings: SettingsService = inject(SettingsService);

  /** Removes the download update subscription. */
  private unsubscribe: (() => void) | null = null;

  /** Whether the downloads already under way have been asked for. */
  private listed: boolean = false;

  /**
   * Lists the downloads already under way once the media server's address is
   * known. A window learns the address shortly after it starts; asking before
   * then sends the request to the page's own origin, which answers with HTML.
   */
  private readonly listWhenConnected: EffectRef = effect((): void => {
    if (!this.electron.serverUrl() || this.listed) {
      return;
    }
    this.listed = true;
    untracked((): void => {
      void this.loadJobs();
    });
  });

  // ==========================================================================
  // State
  // ==========================================================================

  /** The Downloads window's jobs, oldest first. */
  public readonly jobs: WritableSignal<readonly DownloadJob[]> = signal<readonly DownloadJob[]>([]);

  /** A problem to show above the list (a paste with no link, a failed request), or null. */
  public readonly error: WritableSignal<string | null> = signal<string | null>(null);

  /** Whether a link is being dragged over the window. */
  public readonly dragging: WritableSignal<boolean> = signal<boolean>(false);

  // ==========================================================================
  // Derived State
  // ==========================================================================

  /** The jobs, newest first, as the list shows them. */
  public readonly rows: Signal<readonly DownloadJob[]> = computed((): readonly DownloadJob[] => [...this.jobs()].reverse());

  /** Whether any job has finished, failed or been cancelled, so can be cleared. */
  public readonly hasFinished: Signal<boolean> = computed((): boolean => this.jobs().some((job: DownloadJob): boolean => !DownloadsDialog.isActive(job)));

  /** Whether yt-dlp is installed; a download prompt is shown when it is not. */
  public readonly ytdlpInstalled: Signal<boolean> = this.deps.ytdlpInstalled;

  /** Whether a yt-dlp download is running. */
  public readonly ytdlpDownloading: Signal<boolean> = this.deps.isOperationInProgress;

  /** The yt-dlp download's latest progress message, or null when there is none to show. */
  public readonly ytdlpDownloadMessage: Signal<string | null> = computed((): string | null => {
    const progress: InstallProgress | null = this.deps.installProgress();
    return progress?.dependencyId === 'yt-dlp' && progress.status !== 'success' ? progress.message : null;
  });

  /** The paste shortcut as this platform writes it. */
  public readonly pasteShortcut: Signal<string> = computed((): string =>
    this.electron.platformInfo().platform === 'darwin' ? '⌘V' : 'Ctrl+V'
  );

  /** One line saying what a pasted link will be saved as, and where. */
  public readonly settingsSummary: Signal<string> = computed((): string => {
    const folder: string = this.settings.downloadFolder() || 'your Downloads folder';
    if (this.settings.downloadFormat() === 'audio') {
      return `Saving audio (MP3) to ${folder}`;
    }
    const quality: DownloadQuality = this.settings.downloadQuality();
    const label: string = DOWNLOAD_QUALITY_OPTIONS.find((option: {value: DownloadQuality}): boolean => option.value === quality)?.label ?? quality;
    return `Saving video (MP4, ${quality === 'best' ? 'best quality' : `up to ${label}`}) to ${folder}`;
  });

  // ==========================================================================
  // Lifecycle
  // ==========================================================================

  /** Follows download updates; the list itself waits for the server (see listWhenConnected). */
  public ngOnInit(): void {
    this.unsubscribe = this.electron.onDownloadUpdate((update: DownloadUpdate): void => this.apply(update));
  }

  public ngOnDestroy(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  // ==========================================================================
  // Paste and Drop
  // ==========================================================================

  /**
   * Queues every link in pasted text. Listens on the whole document, so the
   * paste works wherever the focus is; the window has no text fields of its
   * own to paste into.
   */
  @HostListener('document:paste', ['$event'])
  public onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    this.queueFromText(event.clipboardData?.getData('text/plain') ?? '');
  }

  /** Accepts a dragged link anywhere in the window. */
  @HostListener('document:dragover', ['$event'])
  public onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    this.dragging.set(true);
  }

  /** Clears the drop highlight once the drag leaves the window. */
  @HostListener('document:dragleave', ['$event'])
  public onDragLeave(event: DragEvent): void {
    if (event.relatedTarget === null) {
      this.dragging.set(false);
    }
  }

  /**
   * Queues every link in dropped text. Prevents the default so the window
   * never navigates to a dropped link.
   */
  @HostListener('document:drop', ['$event'])
  public onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const data: DataTransfer | null = event.dataTransfer;
    this.queueFromText(data?.getData('text/uri-list') || data?.getData('text/plain') || '');
  }

  // ==========================================================================
  // Row Actions
  // ==========================================================================

  /** Stops a download that is looking up its title or downloading. */
  public async cancel(job: DownloadJob): Promise<void> {
    await this.run((): Promise<unknown> => this.electron.cancelDownload(job.id));
  }

  /** Shows a downloaded file in the system file manager. */
  public async reveal(job: DownloadJob): Promise<void> {
    await this.run((): Promise<unknown> => this.electron.revealDownload(job.id));
  }

  /** Takes a finished, failed or cancelled download off the list; its file stays. */
  public async remove(job: DownloadJob): Promise<void> {
    await this.run((): Promise<unknown> => this.electron.removeDownload(job.id));
  }

  /** Takes every finished, failed and cancelled download off the list. */
  public async clearFinished(): Promise<void> {
    const finished: DownloadJob[] = this.jobs().filter((job: DownloadJob): boolean => !DownloadsDialog.isActive(job));
    await this.run((): Promise<unknown> => Promise.all(finished.map((job: DownloadJob): Promise<unknown> => this.electron.removeDownload(job.id))));
  }

  /** Opens Settings at the Downloads page, to change the folder, format or quality. */
  public openSettings(): void {
    void this.electron.showConfigurationWindow('downloads');
  }

  /** Downloads yt-dlp in place; the window switches to the list once it lands. */
  public downloadYtDlp(): void {
    void this.deps.installDependency('yt-dlp');
  }

  // ==========================================================================
  // Template Helpers
  // ==========================================================================

  /** Whether a job is still looking up its title or downloading. */
  public static isActive(job: Readonly<DownloadJob>): boolean {
    return job.status === 'resolving' || job.status === 'downloading';
  }

  /** Whether a job is still running, for the template. */
  public isActive(job: Readonly<DownloadJob>): boolean {
    return DownloadsDialog.isActive(job);
  }

  /** The row's heading: the title once known, the link until then. */
  public heading(job: Readonly<DownloadJob>): string {
    return job.title || job.url;
  }

  /** Download progress as a whole-number percentage. */
  public percent(job: Readonly<DownloadJob>): number {
    return Math.round((job.progress ?? 0) * 100);
  }

  /** The file name a finished download was saved as. */
  public fileName(job: Readonly<DownloadJob>): string {
    return job.filePath?.split(/[\\/]/).pop() ?? '';
  }

  // ==========================================================================
  // Helpers
  // ==========================================================================

  /** Queues each link in some text, or says there were none. */
  private queueFromText(text: string): void {
    const links: string[] = extractLinks(text);
    if (!this.ytdlpInstalled() || !this.electron.serverUrl()) {
      return;
    }
    if (links.length === 0) {
      this.error.set(text.trim() ? 'That isn\'t a link. Copy a video or audio link and paste it here.' : null);
      return;
    }
    this.error.set(null);
    for (const link of links) {
      void this.run((): Promise<unknown> => this.electron.queueDownload(link));
    }
  }

  /** Lists the downloads already under way, keeping any update that arrived first. */
  private async loadJobs(): Promise<void> {
    try {
      const listed: DownloadJob[] = await this.electron.listDownloads();
      this.jobs.update((current: readonly DownloadJob[]): readonly DownloadJob[] => {
        const known: Set<string> = new Set(current.map((job: DownloadJob): string => job.id));
        return [...listed.filter((job: DownloadJob): boolean => !known.has(job.id)), ...current];
      });
    } catch (err: unknown) {
      this.error.set(err instanceof Error ? err.message : 'Could not list downloads');
    }
  }

  /** Applies a job update or removal to the list. Open URL jobs are not listed. */
  private apply(update: DownloadUpdate): void {
    if (update.kind === 'removed') {
      this.jobs.update((jobs: readonly DownloadJob[]): readonly DownloadJob[] => jobs.filter((job: DownloadJob): boolean => job.id !== update.id));
      return;
    }
    const incoming: DownloadJob = update.job;
    if (incoming.origin !== 'downloads') {
      return;
    }
    this.jobs.update((jobs: readonly DownloadJob[]): readonly DownloadJob[] => {
      const index: number = jobs.findIndex((job: DownloadJob): boolean => job.id === incoming.id);
      return index === -1 ? [...jobs, incoming] : jobs.map((job: DownloadJob, i: number): DownloadJob => (i === index ? incoming : job));
    });
  }

  /** Runs a request, showing its failure above the list. */
  private async run(request: () => Promise<unknown>): Promise<void> {
    try {
      await request();
    } catch (err: unknown) {
      this.error.set(err instanceof Error ? err.message : 'Something went wrong');
    }
  }
}
