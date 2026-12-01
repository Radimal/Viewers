/**
 * @jest-environment jsdom
 */
import { reloadOnChunkError } from './chunk-error-handler';

const reload = jest.fn();
Object.defineProperty(window, 'location', { value: { reload }, writable: true });

beforeEach(() => {
  reload.mockClear();
  sessionStorage.clear();
});

describe('reloadOnChunkError', () => {
  it('reloads for a missing JS or CSS chunk', () => {
    expect(reloadOnChunkError('Loading chunk 2169 failed.')).toBe(true);
    sessionStorage.clear();
    expect(
      reloadOnChunkError('Loading CSS chunk 6214 failed.\n(https://view.radimal.ai/6214.css)')
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('reloads at most once a minute, so a really missing chunk cannot loop', () => {
    expect(reloadOnChunkError('Loading CSS chunk 6214 failed.')).toBe(true);
    expect(reloadOnChunkError('Loading CSS chunk 6214 failed.')).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('still reloads if the clock moved back since the last reload', () => {
    sessionStorage.setItem('chunkErrorReloadedAt', String(Date.now() + 3_600_000));
    expect(reloadOnChunkError('Loading CSS chunk 6214 failed.')).toBe(true);
  });

  it('ignores other errors', () => {
    expect(reloadOnChunkError('request failed')).toBe(false);
    expect(reloadOnChunkError(undefined)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
