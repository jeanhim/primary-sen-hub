/**
 * dataLoader.js — Read-only loader for the 4 official JSON databases
 * Strictly uses relative paths ./data/*.json with { cache: 'no-cache' }
 */

export class DataLoadError extends Error {
  constructor(message, { file = '', isProtocolError = false, status = null, cause = null } = {}) {
    super(message);
    this.name = 'DataLoadError';
    this.file = file;
    this.isProtocolError = isProtocolError;
    this.status = status;
    this.cause = cause;
  }
}

/**
 * Lookup map covering all 27 distinct seaCategoryId values in sen_categories.json
 */
const SEA_CATEGORY_LABELS = {
  abridged_paper: '節略版試卷（嚴重肢障／視障）',
  acoustics_and_devices: '聲學環境與助聽配套',
  assistive_tech: '輔助儀器與電腦輸入',
  assistive_tech_vi: '視障輔助儀器與讀屏軟件',
  based_on_coexisting_sen: '按並存 SEN 類別辦理',
  breaks_and_oral: '中段休息與口試安排',
  breaks_vi: '評估中段休息（視障）',
  extra_time: '延長作答時間',
  extra_time_and_breaks: '延長作答時間與中段休息',
  extra_time_conditional: '條件性延長作答時間',
  extra_time_vi: '延長作答時間（視障）',
  invigilation_and_layout: '監考提醒與試卷編排',
  invigilation_and_venue: '考室環境與監考配合',
  listening_and_oral_hi: '聆聽與說話評估調適（聽障）',
  oral_marking_and_time: '說話評分原則與時間調適',
  oral_venue_and_pragmatic: '口試場地與語用支援',
  paper_layout: '試卷的特別編排',
  paper_layout_vi: '試卷編排（放大／點字／電子版）',
  reader_or_screen_reader: '讀卷／電腦讀屏器／查問讀音',
  response_format: '作答形式的特別安排',
  response_format_and_tech: '作答形式與電腦輸入代替書寫',
  severe_functional_support: '嚴重功能缺損綜合調適',
  supervised_breaks: '評估中段休息',
  venue_and_equipment: '考室座位與輔助器材',
  venue_and_reminders: '考室環境與專注提醒',
  venue_breaks_and_reminders: '考室、休息與提醒安排',
  written_language_support: '筆試時間與語言表達支援'
};

const DATA_FILES = [
  { key: 'senData', path: './data/sen_categories.json' },
  { key: 'icebergData', path: './data/symptoms_iceberg.json' },
  { key: 'assessmentRules', path: './data/assessment_rules.json' },
  { key: 'resourcesData', path: './data/resources_links.json' },
  { key: 'teacherToolkits', path: './data/teacher_toolkits.json' },
  { key: 'communicationScripts', path: './data/communication_scripts.json' },
  { key: 'inclusiveActivities', path: './data/inclusive_activities.json' },
  { key: 'varkData', path: './data/vark_strategies.json' },
  { key: 'zpdData', path: './data/zpd_scaffolding.json' },
  { key: 'multisensoryMiData', path: './data/multisensory_mi.json' },
  { key: 'cooperativeData', path: './data/cooperative_learning.json' },
  { key: 'efData', path: './data/executive_functioning.json' },
  { key: 'mindsetData', path: './data/growth_mindset.json' }
];

async function fetchJson(path) {
  if (window.location.protocol === 'file:') {
    throw new DataLoadError(
      '瀏覽器安全限制（file:// CORS）不容許直接雙擊開啟 HTML 時讀取本機 JSON 檔案。',
      { file: path, isProtocolError: true }
    );
  }
  let res;
  try {
    res = await fetch(path, { cache: 'no-cache' });
  } catch (err) {
    throw new DataLoadError(`無法連線讀取資料庫檔案：${path}`, { file: path, cause: err });
  }
  if (!res.ok) {
    throw new DataLoadError(`找不到或無法讀取資料庫檔案（HTTP ${res.status}）：${path}`, {
      file: path,
      status: res.status
    });
  }
  try {
    return await res.json();
  } catch (err) {
    throw new DataLoadError(`資料庫檔案 JSON 格式有誤：${path}`, { file: path, cause: err });
  }
}

export async function loadAllData() {
  const results = await Promise.all(DATA_FILES.map(async (entry) => ({
    key: entry.key,
    json: await fetchJson(entry.path)
  })));

  const store = {};
  for (const { key, json } of results) {
    store[key] = json;
  }

  // Build relational indices (without mutating raw JSON data)
  const categoryById = new Map();
  const categoriesByTag = new Map();
  for (const cat of store.senData.categories || []) {
    categoryById.set(cat.id, cat);
    for (const tag of cat.symptomTags || []) {
      if (!categoriesByTag.has(tag)) categoriesByTag.set(tag, []);
      categoriesByTag.get(tag).push(cat);
    }
  }

  const domainById = new Map();
  const scenariosByDomain = new Map();
  for (const dom of store.icebergData.domains || []) {
    domainById.set(dom.id, dom);
    scenariosByDomain.set(dom.id, []);
  }

  const scenarioByTag = new Map();
  for (const sc of store.icebergData.scenarios || []) {
    scenarioByTag.set(sc.tag, sc);
    if (!scenariosByDomain.has(sc.domain)) {
      scenariosByDomain.set(sc.domain, []);
    }
    scenariosByDomain.get(sc.domain).push(sc);
  }

  const seaTypeById = new Map();
  for (const item of store.assessmentRules.eightAccommodationTypes || []) {
    seaTypeById.set(item.id, item);
  }

  const subjectById = new Map();
  for (const sub of store.teacherToolkits?.subjectDifferentiation?.subjects || []) {
    subjectById.set(sub.id, sub);
  }

  const crisisById = new Map();
  for (const cr of store.teacherToolkits?.classroomCrisis?.scenarios || []) {
    crisisById.set(cr.id, cr);
  }

  const teacherScriptById = new Map();
  for (const ts of store.communicationScripts?.teacherScripts || []) {
    teacherScriptById.set(ts.id, ts);
  }

  const parentScriptById = new Map();
  for (const ps of store.communicationScripts?.parentScripts || []) {
    parentScriptById.set(ps.id, ps);
  }

  const venueById = new Map();
  for (const vn of store.inclusiveActivities?.venues || []) {
    venueById.set(vn.id, vn);
  }

  const varkChannelById = new Map();
  for (const ch of store.varkData?.channels || []) {
    varkChannelById.set(ch.id, ch);
  }

  const varkSenCrosswalkById = new Map();
  for (const cw of store.varkData?.senCrosswalk || []) {
    varkSenCrosswalkById.set(cw.senId, cw);
  }

  const zpdStageById = new Map();
  for (const st of store.zpdData?.grrStages || []) {
    zpdStageById.set(st.id, st);
  }

  const zpdSenById = new Map();
  for (const cw of store.zpdData?.senCrosswalk || []) {
    zpdSenById.set(cw.senId, cw);
  }

  const zpdZoneById = new Map();
  for (const z of store.zpdData?.zones || []) {
    zpdZoneById.set(z.id, z);
  }

  const miIntelligenceById = new Map();
  for (const mi of store.multisensoryMiData?.intelligences || []) {
    miIntelligenceById.set(mi.id, mi);
  }

  const miSenById = new Map();
  for (const cw of store.multisensoryMiData?.senMiCrosswalk || []) {
    miSenById.set(cw.senId, cw);
  }

  const kaganById = new Map();
  for (const kg of store.cooperativeData?.kaganStructures || []) {
    kaganById.set(kg.id, kg);
  }

  const coopRoleById = new Map();
  for (const rl of store.cooperativeData?.inclusiveRoles || []) {
    coopRoleById.set(rl.id, rl);
  }

  const efDomainById = new Map();
  for (const dm of store.efData?.domains || []) {
    efDomainById.set(dm.id, dm);
  }

  const efSenById = new Map();
  for (const cw of store.efData?.senCrosswalk || []) {
    efSenById.set(cw.senId, cw);
  }

  const efCardById = new Map();
  for (const cd of store.efData?.deskCardTemplates || []) {
    efCardById.set(cd.id, cd);
  }

  const mindsetCategoryById = new Map();
  for (const mc of store.mindsetData?.praiseCategories || []) {
    mindsetCategoryById.set(mc.id, mc);
  }

  const mindsetSenById = new Map();
  for (const cw of store.mindsetData?.senCrosswalk || []) {
    mindsetSenById.set(cw.senId, cw);
  }

  return {
    ...store,
    categoryById,
    categoriesByTag,
    domainById,
    scenarioByTag,
    scenariosByDomain,
    seaTypeById,
    subjectById,
    crisisById,
    teacherScriptById,
    parentScriptById,
    venueById,
    varkChannelById,
    varkSenCrosswalkById,
    zpdStageById,
    zpdSenById,
    zpdZoneById,
    miIntelligenceById,
    miSenById,
    kaganById,
    coopRoleById,
    efDomainById,
    efSenById,
    efCardById,
    mindsetCategoryById,
    mindsetSenById,
    getSeaLabel(seaCategoryId) {
      if (SEA_CATEGORY_LABELS[seaCategoryId]) return SEA_CATEGORY_LABELS[seaCategoryId];
      if (seaTypeById.has(seaCategoryId)) return seaTypeById.get(seaCategoryId).nameZh;
      return seaCategoryId || '評估調適';
    }
  };
}
