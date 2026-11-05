/**
 * Plain-language reasons for the file errors that come from the file itself, shown in the
 * run log beside the raw message.
 */
export enum FileErrorReason {
  UNREADABLE = 'damaged, or not the format its extension says',
  INCOMPLETE = 'incomplete or damaged: the video index is missing',
  FOLDER = 'a folder named like a video',
}

const PATTERNS: [RegExp, FileErrorReason][] = [
  [/No moov box|moov atom not found/i, FileErrorReason.INCOMPLETE],
  [/Invalid data found when processing input|Unrecognized video container/i, FileErrorReason.UNREADABLE],
  [/EISDIR|Is a directory/i, FileErrorReason.FOLDER],
]

// Null when the message is not about the file itself
export function fileErrorReason(message: string | undefined): FileErrorReason | null {
  if (!message) {
    return null
  }

  return PATTERNS.find(([pattern]) => pattern.test(message))?.[1] ?? null
}

// The run log details of a file error: the raw message, and the plain reason when there is one
export function fileErrorDetails(message: string | undefined): { message: string | undefined, reason?: FileErrorReason } {
  const reason = fileErrorReason(message)
  return reason ? { message, reason } : { message }
}
