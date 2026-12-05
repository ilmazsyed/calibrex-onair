// Used by Calibrex OnAir when it builds a customer's Worker from the core bundle: puts the
// customer's site into the bundle (see SLOT in runtime.js). Fails loudly if the slot is missing.
export function fillWorkerSite(bundle, site) {
  const slot = '"__SITE_JSON__"';
  const count = bundle.split(slot).length - 1;
  if (count !== 1) throw new Error(`The Worker bundle should hold the site slot once; found ${count}.`);
  return bundle.replace(slot, () => JSON.stringify(JSON.stringify(site)));
}
