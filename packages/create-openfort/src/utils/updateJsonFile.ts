import {
  closeSync,
  ftruncateSync,
  openSync,
  readFileSync,
  writeSync,
} from "node:fs";

export function updateJsonFile<T>(
  filePath: string,
  updater: (data: T) => boolean,
): void {
  let fd: number;
  try {
    fd = openSync(filePath, "r+");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return;
    }
    throw err;
  }

  try {
    const data = JSON.parse(readFileSync(fd, "utf8")) as T;
    if (!updater(data)) {
      return;
    }
    const updated = `${JSON.stringify(data, null, 2)}\n`;
    ftruncateSync(fd, 0);
    writeSync(fd, updated, 0, "utf8");
  } finally {
    closeSync(fd);
  }
}
