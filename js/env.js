/* حارس البيئة — قرار واحد، من غير أي اعتماد على Firebase، عشان يتختبر لوحده. */
export const PROD_PROJECT = "electrocare-app-32457";

export function decideEnv(isPreview, prodCfg, testCfg) {
  if (!prodCfg || !prodCfg.projectId) return { ok: false, reason: "prod-config-missing" };
  if (!isPreview) {
    /* الإنتاج لازم يشتغل على مشروع الإنتاج بالاسم، وإلا ما يشتغلش */
    if (prodCfg.projectId !== PROD_PROJECT) return { ok: false, reason: "prod-config-wrong-project" };
    return { ok: true, cfg: prodCfg, env: "prod" };
  }
  if (testCfg && testCfg.projectId) {
    if (testCfg.projectId === prodCfg.projectId || testCfg.projectId === PROD_PROJECT) {
      return { ok: false, reason: "preview-pointing-at-prod" };
    }
    return { ok: true, cfg: testCfg, env: "test" };
  }
  /* fail-closed: معاينة من غير إعدادات اختبار = ما تشتغلش، مش ترجع للإنتاج */
  return { ok: false, reason: "preview-test-config-missing" };
}
