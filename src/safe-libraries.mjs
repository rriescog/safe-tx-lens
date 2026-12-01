// Safe's own batching libraries. A Safe runs several calls in one transaction
// by delegatecalling MultiSend, so that delegatecall is routine when, and only
// when, the target is one of these deployments and its runtime code matches.
// Addresses and runtime code hashes are copied from safe-global/safe-deployments
// at commit 7dcfd957ff44e627d7355b398ecde82b73b10a3f (src/assets/v*/multi_send*.json).
const DEPLOYMENTS = [
  ['MultiSend', '1.1.1', '0x8D29bE29923b68abfDD21e541b9374737B49cdAD', '0xe4e9b4d4c1e3ff06cd51afe0b51eb1b22c0bab51eab38d428ee74540a5ff603e'],
  ['MultiSend', '1.3.0', '0xA238CBeb142c10Ef7Ad8442C6D1f9E89e07e7761', '0x0208282bd262360d0320862c5ac70f375f5ed3b9d89a83a615b4d398415bdc83'],
  ['MultiSend', '1.3.0', '0x998739BFdAAdde7C933B942a68053933098f9EDa', '0x81db0e4afdf5178583537b58c5ad403bd47a4ac7f9bde2442ef3e341d433126a'],
  ['MultiSend', '1.3.0', '0x0dFcccB95225ffB03c6FBB2559B530C2B7C8A912', '0xd9aa004a59b3738a108e747e578ae409b84e9f3ffd689d81b10f4d96000c5f5c'],
  ['MultiSendCallOnly', '1.3.0', '0x40A2aCCbd92BCA938b02010E17A5b8929b49130D', '0xa9865ac2d9c7a1591619b188c4d88167b50df6cc0c5327fcbd1c8c75f7c066ad'],
  ['MultiSendCallOnly', '1.3.0', '0xA1dabEF33b3B82c7814B6D82A79e50F4AC44102B', '0xa9865ac2d9c7a1591619b188c4d88167b50df6cc0c5327fcbd1c8c75f7c066ad'],
  ['MultiSendCallOnly', '1.3.0', '0xf220D3b4DFb23C4ade8C88E526C1353AbAcbC38F', '0x064ddbf252714bcd4cb79f679e8c12df96d998ce07bbb13b3118c1dbf4a31942'],
  ['MultiSend', '1.4.1', '0x38869bf66a61cF6bDB996A6aE40D5853Fd43B526', '0x0e4f7fc66550a322d1e7688e181b75e217e662a4f3f4d6a29b22bc61217c4b77'],
  ['MultiSend', '1.4.1', '0x309D0B190FeCCa8e1D5D8309a16F7e3CB133E885', '0xcb372f27aba6983e7b54997ebb4a75c35876b2a279238ab914c5415de1e95137'],
  ['MultiSendCallOnly', '1.4.1', '0x9641d764fc13c8B624c04430C7356C1C7C8102e2', '0xecd5bd14a08c5d2122379900b2f272bdf107a7e92423c10dd5fe3254386c9939'],
  ['MultiSendCallOnly', '1.4.1', '0x0408EF011960d02349d50286D20531229BCef773', '0x44c70b30fed5c3a07358a52c2fb028f651031010ef99e4d8c3b45c208e88a264'],
  ['MultiSend', '1.5.0', '0x218543288004CD07832472D464648173c77D7eB7', '0xca1147a12963172a93910c5cb2bfa5ad0e941c7f03fc7eb017dd06a8ea4e5604'],
  ['MultiSendCallOnly', '1.5.0', '0xA83c336B20401Af773B6219BA5027174338D1836', '0xcdbdcec38d2f1c7d961b0029ff8416b7e86e9974d6f0e9c9580c7d17fcfb6663'],
];
const BY_ADDRESS = new Map(DEPLOYMENTS.map(([name, version, address, codeHash]) => [address.toLowerCase(), { name, version, codeHash }]));

// An address match alone says where Safe deployed the library, not what code
// this chain holds there. Status starts at address_match and is settled by
// confirmSafeLibraries once the runtime code has been read.
export function safeLibrary(address) {
  const known = BY_ADDRESS.get(String(address ?? '').toLowerCase());
  return known ? { name: known.name, version: known.version, status: 'address_match' } : null;
}

export function confirmSafeLibraries(call, targetChecks = []) {
  const hashes = new Map(targetChecks.filter(target => target.bytecodeHash).map(target => [target.address.toLowerCase(), target.bytecodeHash.toLowerCase()]));
  const visit = node => {
    if (node.library) {
      const seen = hashes.get(node.to.toLowerCase());
      if (seen) node.library.status = seen === BY_ADDRESS.get(node.to.toLowerCase()).codeHash ? 'code_match' : 'code_mismatch';
    }
    node.children?.forEach(visit);
  };
  visit(call);
  return call;
}
