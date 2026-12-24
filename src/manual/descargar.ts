/** Ofrece un archivo a quien usa la página. Un artefacto de Claude no permite
    descargas directas: hay que pedírselas. */
export async function descargar(filename: string, data: Blob): Promise<void> {
  const claude = (window as any).claude;
  if (claude?.use) {
    const descargas = await claude.use('downloads');
    if (!descargas) throw new Error('Aquí no se pueden descargar archivos.');
    await descargas.save({ filename, data }).catch(() => { throw new Error('El archivo no se descargó.'); });
    return;
  }
  const url = URL.createObjectURL(data);
  const enlace = Object.assign(document.createElement('a'), { href: url, download: filename });
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
