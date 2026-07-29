(function defineBiliCdnNodes(root) {
  "use strict";

  const nodes = [
    { host: "upos-sz-mirrorhwb.bilivideo.com", label: "Huawei b", group: "core", safe: true },
    { host: "upos-sz-mirroralib.bilivideo.com", label: "Ali b", group: "core", safe: true },
    { host: "upos-sz-mirror08c.bilivideo.com", label: "08c", group: "core", safe: true },
    { host: "upos-sz-mirror08h.bilivideo.com", label: "08h", group: "core", safe: true },
    { host: "upos-sz-mirrorbos.bilivideo.com", label: "Baidu BOS", group: "core", safe: true },
    { host: "upos-sz-mirrorali.bilivideo.com", label: "Alibaba Cloud", group: "core", safe: true },
    { host: "upos-sz-mirrorhw.bilivideo.com", label: "Huawei Cloud", group: "core", safe: true },
    { host: "upos-sz-mirrorcos.bilivideo.com", label: "Tencent COS", group: "core", safe: true },
    { host: "upos-sz-mirrorcosb.bilivideo.com", label: "Tencent COS b", group: "core", safe: true },

    { host: "upos-tf-all-hw.bilivideo.com", label: "TF Huawei", group: "tf", safe: true },
    { host: "upos-tf-all-tx.bilivideo.com", label: "TF Tencent", group: "tf", safe: true },
    { host: "upos-tf-all-js.bilivideo.com", label: "TF JS", group: "tf", safe: true },
    { host: "upos-sz-upcdnbda2.bilivideo.com", label: "UPCDN Baidu 2", group: "upcdn", safe: true },
    { host: "upos-sz-upcdnhw.bilivideo.com", label: "UPCDN Huawei", group: "upcdn", safe: true },
    { host: "upos-sz-upcdntx.bilivideo.com", label: "UPCDN Tencent", group: "upcdn", safe: true },
    { host: "upos-sz-upcdnws.bilivideo.com", label: "UPCDN Wangsu", group: "upcdn", safe: true },
    { host: "upos-sz-mirrorbd.bilivideo.com", label: "Baidu mirror", group: "upcdn", safe: true },
    { host: "upos-sz-mirrorbda2.bilivideo.com", label: "Baidu mirror 2", group: "upcdn", safe: true },
    { host: "upos-sz-mirrorws.bilivideo.com", label: "Wangsu mirror", group: "upcdn", safe: true },

    { host: "upos-sz-mirroraliov.bilivideo.com", label: "Ali overseas", group: "overseas", safe: true },
    { host: "upos-sz-mirrorcosov.bilivideo.com", label: "COS overseas / Gcore-backed", group: "overseas", safe: true },
    { host: "upos-sz-mirrorhwov.bilivideo.com", label: "Huawei overseas", group: "overseas", safe: true },
    { host: "upos-sz-mirrorcf1ov.bilivideo.com", label: "Cloudflare ov", group: "overseas", safe: true },
    { host: "upos-sz-mirrorasiaov.bilivideo.com", label: "Asia ov", group: "overseas", safe: true },

    { host: "upos-sz-mirroralibstar1.bilivideo.com", label: "BStar Ali", group: "bstar", safe: true },
    { host: "upos-sz-mirrorcosbstar1.bilivideo.com", label: "BStar COS", group: "bstar", safe: true },
    { host: "upos-sz-mirrorcosbstar.bilivideo.com", label: "BStar COS legacy", group: "bstar", safe: true },
    { host: "upos-sz-originbstar.bilivideo.com", label: "BStar origin", group: "bstar", safe: false },

    { host: "cn-hk-eq-01-01.bilivideo.com", label: "HK Equinix 01", group: "hk", safe: true },
    { host: "cn-hk-eq-01-03.bilivideo.com", label: "HK Equinix 03", group: "hk", safe: true },
    { host: "cn-hk-eq-01-06.bilivideo.com", label: "HK Equinix 06", group: "hk", safe: true },
    { host: "cn-hk-eq-01-07.bilivideo.com", label: "HK Equinix 07", group: "hk", safe: true },
    { host: "cn-hk-eq-01-08.bilivideo.com", label: "HK Equinix 08", group: "hk", safe: true },
    { host: "cn-hk-eq-01-09.bilivideo.com", label: "HK Equinix 09", group: "hk", safe: true },
    { host: "cn-hk-eq-01-10.bilivideo.com", label: "HK Equinix 10", group: "hk", safe: true },
    { host: "cn-hk-eq-01-11.bilivideo.com", label: "HK Equinix 11", group: "hk", safe: true },
    { host: "cn-hk-eq-01-12.bilivideo.com", label: "HK Equinix 12", group: "hk", safe: true },
    { host: "cn-hk-eq-01-13.bilivideo.com", label: "HK Equinix 13", group: "hk", safe: true },
    { host: "cn-hk-eq-01-14.bilivideo.com", label: "HK Equinix 14", group: "hk", safe: true },
    { host: "cn-hk-eq-bcache-13.bilivideo.com", label: "HK bcache 13", group: "hk", safe: true },

    { host: "d1--ov-gotcha01.bilivideo.com", label: "OV gotcha 01", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha03.bilivideo.com", label: "OV gotcha 03", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha05.bilivideo.com", label: "OV gotcha 05", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha07.bilivideo.com", label: "OV gotcha 07", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha207.bilivideo.com", label: "OV gotcha 207", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha207b.bilivideo.com", label: "OV gotcha 207b", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha208.bilivideo.com", label: "OV gotcha 208", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha209.bilivideo.com", label: "OV gotcha 209", group: "gotcha", safe: false },
    { host: "d1--ov-gotcha210.bilivideo.com", label: "OV gotcha 210", group: "gotcha", safe: false },
    { host: "d1--tf-gotcha01.bilivideo.com", label: "TF gotcha 01", group: "gotcha", safe: false },
    { host: "d1--tf-gotcha04.bilivideo.com", label: "TF gotcha 04", group: "gotcha", safe: false },
    { host: "d1--tf-gotcha08.bilivideo.com", label: "TF gotcha 08", group: "gotcha", safe: false },

    { host: "upos-hz-mirrorakam.akamaized.net", label: "Akamai HZ", group: "akamai", safe: false },
    { host: "upos-sz-mirrorakam.akamaized.net", label: "Akamai SZ", group: "akamai", safe: false },
    { host: "upos-bstar-mirrorakam.akamaized.net", label: "BStar Akamai", group: "akamai", safe: false },
    { host: "upos-bstar1-mirrorakam.akamaized.net", label: "BStar1 Akamai", group: "akamai", safe: false },

    { host: "upos-sz-mirrorks3.bilivideo.com", label: "Kingsoft KS3", group: "legacy", safe: false },
    { host: "upos-sz-mirrorks3b.bilivideo.com", label: "Kingsoft KS3 b", group: "legacy", safe: false },
    { host: "upos-sz-mirrorks3c.bilivideo.com", label: "Kingsoft KS3 c", group: "legacy", safe: false },
    { host: "upos-sz-mirrorks32.bilivideo.com", label: "Kingsoft KS32", group: "legacy", safe: false },
    { host: "upos-sz-mirrorkodo.bilivideo.com", label: "Qiniu Kodo", group: "legacy", safe: false },
    { host: "upos-sz-mirrorkodob.bilivideo.com", label: "Qiniu Kodo b", group: "legacy", safe: false }
  ];

  const seen = new Set();
  root.BILI_CDN_NODES = nodes.filter((node) => {
    const host = node.host.toLowerCase();
    if (seen.has(host)) return false;
    seen.add(host);
    node.host = host;
    return true;
  });
})(globalThis);
