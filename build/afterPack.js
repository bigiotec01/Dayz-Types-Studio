// Pone el ícono y la versión en el .exe sin depender de rcedit/wine (funciona igual en Windows y Linux).
const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const info = ctx.packager.appInfo;
  const exePath = path.join(ctx.appOutDir, info.productFilename + '.exe');
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const group = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)[0];
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const v = info.version.split('.').map(n => parseInt(n, 10) || 0);
  while (v.length < 4) v.push(0);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    FileDescription: info.productName, ProductName: info.productName, CompanyName: 'bigiotec01',
    LegalCopyright: info.copyright, OriginalFilename: info.productFilename + '.exe', InternalName: 'DayZTypesStudio'
  });
  vi.setFileVersion(...v); vi.setProductVersion(...v);
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('  • ícono y versión puestos en', path.basename(exePath), info.version);
};
