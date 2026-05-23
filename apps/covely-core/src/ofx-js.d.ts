declare module 'ofx-js' {
  export function parse(ofxText: string): Promise<any>;
}
