export const isNative = () => Boolean(window.Capacitor?.isNativePlatform?.());
export async function registerBackHandler(handler) {
  if(!isNative())return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton',()=>handler(()=>App.exitApp()));
}
export async function scanNative() {
  const { CapacitorBarcodeScanner } = await import('@capacitor/barcode-scanner');
  const result = await CapacitorBarcodeScanner.scanBarcode({ hint: 17, scanInstructions: 'Scan the UPC or EAN barcode on the packaging', scanButton: false });
  return result.ScanResult;
}
export async function shareFile(filename, data, mime) {
  if (isNative()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const result = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: filename, url: result.uri });
  } else {
    const url = URL.createObjectURL(new Blob([data], { type: mime }));
    const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
