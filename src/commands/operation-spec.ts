export type FlagKind = 'string' | 'number' | 'boolean' | 'string-array' | 'json';

export interface OperationOption {
  name: string;
  flag: string;
  in: 'query' | 'header' | 'body';
  kind: FlagKind;
  required: boolean;
  describe: string;
}

export interface OperationSpec {
  operationId: string;
  route: string;
  ns: string;
  describe: string;
  command: string;
  positionals: string[];
  options: OperationOption[];
  rawBodyFlag?: string;
  paged: boolean;
  job: boolean;
}
