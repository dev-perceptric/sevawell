declare module 'virtual:web-bridge' {
  type What = 'demo' | 'sign-in' | 'account';
  export function whatIsThis(): Promise<What>;
  export function open(what: What): void;
}
