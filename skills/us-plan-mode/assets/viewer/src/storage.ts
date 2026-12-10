export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, serialized: string): boolean {
  try {
    window.localStorage.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}
