declare module "scratch-parser" {
  interface ScratchParserValidationError {
    validationError?: string;
    sb2Errors?: unknown[];
    sb3Errors?: unknown[];
  }

  type ScratchParserError = string | ScratchParserValidationError | Error;

  type ScratchParserCallback = (
    err: ScratchParserError | null,
    result?: [project: unknown, zip: unknown],
  ) => void;

  function scratchParser(input: Buffer | string, isSprite: boolean, callback: ScratchParserCallback): void;

  export default scratchParser;
}
