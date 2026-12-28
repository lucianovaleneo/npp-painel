const fluxo = async (dados: Blob, t: GenericTransformStream) =>
  new Uint8Array(await new Response(dados.stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, any>)).arrayBuffer());

export const compactar = (obj: unknown) => fluxo(new Blob([JSON.stringify(obj)]), new CompressionStream('gzip'));
export const descompactar = async <T>(partes: Uint8Array[]): Promise<T> =>
  JSON.parse(new TextDecoder().decode(await fluxo(new Blob(partes as BlobPart[]), new DecompressionStream('gzip')))) as T;
