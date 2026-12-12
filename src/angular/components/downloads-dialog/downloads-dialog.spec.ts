/**
 * @fileoverview Tests for DownloadsDialog.
 *
 * Tests cover:
 * - Pulling links out of pasted and dropped text
 * - Pasting and dropping: one queued download per link, the hint for a paste
 *   with no link, and nothing queued while yt-dlp is missing
 * - Listing downloads already under way, merged with updates that arrive first
 * - Following job updates and removals, ignoring Open URL jobs
 * - The row actions (cancel, show in folder, remove, clear finished)
 * - The settings summary in the footer
 * - What each row shows for each status
 *
 * @module app/components/downloads-dialog.spec
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {signal, type WritableSignal} from '@angular/core';
import {DownloadsDialog, extractLinks} from './downloads-dialog';
import {ElectronService, type DownloadJob, type DownloadUpdate} from '../../services/electron.service';
import {DependencyService} from '../../services/dependency.service';
import {SettingsService, type DownloadFormat, type DownloadQuality} from '../../services/settings.service';

// ============================================================================
// Helpers
// ============================================================================

/**
 * Builds a Downloads-window job.
 *
 * @param overrides - Fields to override on the default job
 * @returns A download job
 */
function createJob(overrides: Partial<DownloadJob> = {}): DownloadJob {
  return {
    id: 'job-1',
    url: 'https://example.com/v',
    format: 'video',
    origin: 'downloads',
    status: 'downloading',
    progress: 0.42,
    title: 'A Video',
    filePath: null,
    errorMessage: null,
    ...overrides,
  };
}

/** A paste event carrying some text. */
function pasteOf(text: string): ClipboardEvent {
  return {preventDefault: vi.fn(), clipboardData: {getData: (): string => text}} as unknown as ClipboardEvent;
}

/** A drop event carrying data of the given types. */
function dropOf(data: Record<string, string>): DragEvent {
  return {preventDefault: vi.fn(), dataTransfer: {getData: (type: string): string => data[type] ?? ''}} as unknown as DragEvent;
}

/** Lets pending promises settle. */
function settle(): Promise<void> {
  return new Promise((resolve: () => void): void => { setTimeout(resolve, 0); });
}

// ============================================================================
// Tests
// ============================================================================

describe('extractLinks', (): void => {
  it('finds every http and https link, in order, without duplicates', (): void => {
    expect(extractLinks('see https://a.com/x and http://b.com/y, then https://a.com/x again'))
      .toEqual(['https://a.com/x', 'http://b.com/y']);
  });

  it('leaves off punctuation that ends the sentence around a link', (): void => {
    expect(extractLinks('Watch this (https://a.com/watch?v=1).')).toEqual(['https://a.com/watch?v=1']);
  });

  it('finds a link on each line of a uri-list', (): void => {
    expect(extractLinks('https://a.com/1\r\nhttps://a.com/2')).toEqual(['https://a.com/1', 'https://a.com/2']);
  });

  it('ignores text with no link, and other schemes', (): void => {
    expect(extractLinks('just words file:///etc/passwd')).toEqual([]);
  });
});

describe('DownloadsDialog', (): void => {
  let fixture: ComponentFixture<DownloadsDialog>;
  let component: DownloadsDialog;
  let electron: Record<string, ReturnType<typeof vi.fn> | WritableSignal<unknown>>;
  let ytdlpInstalled: WritableSignal<boolean>;
  let folder: WritableSignal<string>;
  let format: WritableSignal<DownloadFormat>;
  let quality: WritableSignal<DownloadQuality>;
  let listed: DownloadJob[];
  let serverUrl: WritableSignal<string>;
  let notify: (update: DownloadUpdate) => void;

  beforeEach((): void => {
    listed = [];
    serverUrl = signal('http://127.0.0.1:4100');
    ytdlpInstalled = signal(true);
    folder = signal('');
    format = signal<DownloadFormat>('video');
    quality = signal<DownloadQuality>('best');
    electron = {
      serverUrl,
      platformInfo: signal({platform: 'darwin', supportsGlass: true, systemTheme: 'dark'}),
      onDownloadUpdate: vi.fn((callback: (update: DownloadUpdate) => void): () => void => {
        notify = callback;
        return vi.fn();
      }),
      listDownloads: vi.fn(async (): Promise<DownloadJob[]> => listed),
      queueDownload: vi.fn().mockResolvedValue({jobId: 'new'}),
      cancelDownload: vi.fn().mockResolvedValue({cancelled: true}),
      removeDownload: vi.fn().mockResolvedValue({removed: true}),
      revealDownload: vi.fn().mockResolvedValue({revealed: true}),
      showConfigurationWindow: vi.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      imports: [DownloadsDialog],
      providers: [
        {provide: ElectronService, useValue: electron},
        {
          provide: DependencyService,
          useValue: {ytdlpInstalled, isOperationInProgress: signal(false), installProgress: signal(null), installDependency: vi.fn()},
        },
        {
          provide: SettingsService,
          useValue: {downloadFolder: folder, downloadFormat: format, downloadQuality: quality},
        },
      ],
    });
  });

  /** Creates the component, lists the existing jobs, and renders. */
  async function create(): Promise<void> {
    fixture = TestBed.createComponent(DownloadsDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  /** The rendered text of the window. */
  function text(): string {
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  // ==========================================================================
  // Paste and drop
  // ==========================================================================

  describe('paste and drop', (): void => {
    it('queues a download for a pasted link', async (): Promise<void> => {
      await create();
      const event: ClipboardEvent = pasteOf('https://youtu.be/abc');

      component.onPaste(event);

      expect(event.preventDefault).toHaveBeenCalled();
      expect(electron['queueDownload']).toHaveBeenCalledWith('https://youtu.be/abc');
    });

    it('queues one download for each link in a paste', async (): Promise<void> => {
      await create();

      component.onPaste(pasteOf('https://a.com/1\nhttps://a.com/2'));

      expect(electron['queueDownload']).toHaveBeenCalledTimes(2);
    });

    it('explains when the pasted text has no link', async (): Promise<void> => {
      await create();

      component.onPaste(pasteOf('hello'));

      expect(electron['queueDownload']).not.toHaveBeenCalled();
      expect(component.error()).toMatch(/isn't a link/);
    });

    it('clears that hint once a link is pasted', async (): Promise<void> => {
      await create();
      component.onPaste(pasteOf('hello'));

      component.onPaste(pasteOf('https://a.com/1'));

      expect(component.error()).toBeNull();
    });

    it('queues nothing while yt-dlp is missing', async (): Promise<void> => {
      ytdlpInstalled.set(false);
      await create();

      component.onPaste(pasteOf('https://a.com/1'));

      expect(electron['queueDownload']).not.toHaveBeenCalled();
    });

    it('queues a dropped link, preferring the uri-list', async (): Promise<void> => {
      await create();
      const event: DragEvent = dropOf({'text/uri-list': 'https://a.com/dropped', 'text/plain': 'Some title'});

      component.onDrop(event);

      expect(event.preventDefault).toHaveBeenCalled();
      expect(electron['queueDownload']).toHaveBeenCalledWith('https://a.com/dropped');
    });

    it('highlights the window while a link is dragged over it', async (): Promise<void> => {
      await create();

      component.onDragOver({preventDefault: vi.fn(), dataTransfer: {dropEffect: 'none'}} as unknown as DragEvent);
      expect(component.dragging()).toBe(true);

      component.onDrop(dropOf({}));
      expect(component.dragging()).toBe(false);
    });

    it('shows a failed request above the list', async (): Promise<void> => {
      (electron['queueDownload'] as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('Server unavailable'));
      await create();

      component.onPaste(pasteOf('https://a.com/1'));
      await settle();

      expect(component.error()).toBe('Server unavailable');
    });
  });

  // ==========================================================================
  // Listing and updates
  // ==========================================================================

  describe('listing and updates', (): void => {
    it('lists downloads already under way, newest first', async (): Promise<void> => {
      listed = [createJob({id: 'old', title: 'Old'}), createJob({id: 'new', title: 'New'})];

      await create();

      expect(component.rows().map((job: DownloadJob): string => job.id)).toEqual(['new', 'old']);
    });

    it('waits for the server address before listing, then lists once', async (): Promise<void> => {
      serverUrl.set('');
      listed = [createJob()];
      await create();

      expect(electron['listDownloads']).not.toHaveBeenCalled();

      serverUrl.set('http://127.0.0.1:4100');
      fixture.detectChanges();
      await settle();
      serverUrl.set('http://127.0.0.1:4200');
      fixture.detectChanges();
      await settle();

      expect(electron['listDownloads']).toHaveBeenCalledTimes(1);
      expect(component.jobs()).toEqual([createJob()]);
    });

    it('queues nothing pasted before the server address is known', async (): Promise<void> => {
      serverUrl.set('');
      await create();

      component.onPaste(pasteOf('https://a.com/1'));

      expect(electron['queueDownload']).not.toHaveBeenCalled();
    });

    it('keeps an update that arrived before the list did', async (): Promise<void> => {
      listed = [createJob({id: 'a', progress: 0.1})];
      fixture = TestBed.createComponent(DownloadsDialog);
      component = fixture.componentInstance;
      fixture.detectChanges();

      notify({kind: 'job', job: createJob({id: 'a', progress: 0.9})});
      await settle();

      expect(component.jobs()).toEqual([createJob({id: 'a', progress: 0.9})]);
    });

    it('adds a new job and updates it as it progresses', async (): Promise<void> => {
      await create();

      notify({kind: 'job', job: createJob({status: 'resolving', progress: null, title: ''})});
      notify({kind: 'job', job: createJob({progress: 0.5})});

      expect(component.jobs()).toEqual([createJob({progress: 0.5})]);
    });

    it('ignores downloads from the Open URL window', async (): Promise<void> => {
      await create();

      notify({kind: 'job', job: createJob({origin: 'open-url'})});

      expect(component.jobs()).toEqual([]);
    });

    it('drops a removed job', async (): Promise<void> => {
      listed = [createJob({id: 'a'}), createJob({id: 'b'})];
      await create();

      notify({kind: 'removed', id: 'a'});

      expect(component.jobs().map((job: DownloadJob): string => job.id)).toEqual(['b']);
    });
  });

  // ==========================================================================
  // Row actions
  // ==========================================================================

  describe('row actions', (): void => {
    it('cancels, reveals and removes by job id', async (): Promise<void> => {
      await create();
      const job: DownloadJob = createJob({id: 'x'});

      await component.cancel(job);
      await component.reveal(job);
      await component.remove(job);

      expect(electron['cancelDownload']).toHaveBeenCalledWith('x');
      expect(electron['revealDownload']).toHaveBeenCalledWith('x');
      expect(electron['removeDownload']).toHaveBeenCalledWith('x');
    });

    it('clears only the downloads that are no longer running', async (): Promise<void> => {
      listed = [
        createJob({id: 'running'}),
        createJob({id: 'looking', status: 'resolving'}),
        createJob({id: 'done', status: 'done'}),
        createJob({id: 'failed', status: 'error'}),
        createJob({id: 'stopped', status: 'cancelled'}),
      ];
      await create();

      await component.clearFinished();

      expect((electron['removeDownload'] as ReturnType<typeof vi.fn>).mock.calls.map((call: unknown[]): unknown => call[0]))
        .toEqual(['done', 'failed', 'stopped']);
    });

    it('opens Settings at the Downloads page', async (): Promise<void> => {
      await create();

      component.openSettings();

      expect(electron['showConfigurationWindow']).toHaveBeenCalledWith('downloads');
    });
  });

  // ==========================================================================
  // Rendering
  // ==========================================================================

  describe('rendering', (): void => {
    it('invites a paste with the platform shortcut when the list is empty', async (): Promise<void> => {
      await create();

      expect(text()).toContain('Paste a link with ⌘V, or drop one here');
    });

    it('offers to download yt-dlp when it is missing', async (): Promise<void> => {
      ytdlpInstalled.set(false);
      await create();

      expect(text()).toContain('Download yt-dlp');
    });

    it.each<[string, Partial<DownloadJob>, string]>([
      ['looking up', {status: 'resolving', title: ''}, 'Looking up the link…'],
      ['downloading', {status: 'downloading', progress: 0.42}, '42%'],
      ['done', {status: 'done', filePath: '/Users/me/Downloads/A Video.mp4'}, 'Saved as A Video.mp4'],
      ['failed', {status: 'error', errorMessage: 'ERROR: Private video'}, 'ERROR: Private video'],
      ['cancelled', {status: 'cancelled'}, 'Cancelled'],
    ])('shows a %s download', async (_label: string, overrides: Partial<DownloadJob>, expected: string): Promise<void> => {
      listed = [createJob(overrides)];

      await create();

      expect(text()).toContain(expected);
    });

    it('shows the link until the title is known', async (): Promise<void> => {
      listed = [createJob({status: 'resolving', title: '', url: 'https://example.com/pending'})];

      await create();

      expect(text()).toContain('https://example.com/pending');
    });

    it('summarises best-quality video into the Downloads folder by default', async (): Promise<void> => {
      await create();

      expect(component.settingsSummary()).toBe('Saving video (MP4, best quality) to your Downloads folder');
    });

    it('summarises a capped quality and a chosen folder', async (): Promise<void> => {
      folder.set('/Volumes/Media');
      quality.set('720p');
      await create();

      expect(component.settingsSummary()).toBe('Saving video (MP4, up to 720p) to /Volumes/Media');
    });

    it('summarises audio without a quality', async (): Promise<void> => {
      format.set('audio');
      await create();

      expect(component.settingsSummary()).toBe('Saving audio (MP3) to your Downloads folder');
    });
  });
});
