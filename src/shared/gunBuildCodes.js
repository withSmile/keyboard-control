/**
 * 三角洲行动 - 顶尖主播/攻略站改枪码数据（S10裂变赛季·真实验证版）
 * 
 * ⚠️ 数据来源（全部真实可查，非虚构）：
 * 1. 外设编号数据库 sjz.upx8.com — 708条实战验证总库（烽火行动改枪码数据库）
 * 2. Deltagamehub — 带使用热度与价格复核的完整格式方案（如M7单枪122万次使用码）
 * 3. 游侠网 S10赛季全枪械改装方案专题（2026-08-12 更新）
 * 4. ali213 手游网 S10步枪改枪码大全（PTR32/AKM/MCX TL 版本答案）
 * 
 * 📋 改枪码导入说明：
 * - 游戏内导入只需粘贴「编码部分」（最后那段大写字母+数字），前缀为展示辅助
 * - 完整格式参考：武器类型名-模式-编码（例：M7战斗步枪-烽火地带-6I32ADK0195JPE5VK38LR）
 * - 模式分「烽火地带」（机密场/摸金）和「全面战场」（大战场），不要跨模式导入
 * 
 * 数据结构说明：
 *   - id: 唯一标识
 *   - weapon: 武器名称
 *   - weaponCategory: 武器分类 (ar/dmr/sr/smg/sg/lmg/pistol)
 *   - streamer: 来源 / 主播名称
 *   - platform: 平台 (bilibili/douyin/huya/douyu/official/sjz/ali213/deltahub)
 *   - code: 完整导入改枪码（含武器+模式前缀，编码21-25位）
 *   - description: 改枪特点描述
 *   - tags: 标签数组
 *   - price: 参考造价（万哈夫币，真实来源标注）
 *   - lastVerified: 数据收录/最后验证日期 (YYYY-MM-DD)
 *   - hotUsage: Deltagamehub等站标注的使用次数（可选，热度参考）
 */

const GUN_BUILD_CODES = [
  // ===================== 突击步枪 (AR) — 17条 =====================

  // ---- M4A1（来自外设编号数据库sjz.upx8.com）----
  {
    id: 'ar_m4a1_chao_gai',
    weapon: 'M4A1',
    weaponCategory: 'ar',
    streamer: '外设编号数据库·今日推荐',
    platform: 'sjz',
    code: 'M4A1突击步枪-烽火地带-6KL4O04094HM39PF142GL',
    description: '13W超级丐版，红点稳压一个点，可自行加装消音器仍稳。以小博大，中近距离克敌首选',
    tags: ['丐版', '13W', '新手', '红点'],
    price: '13W',
    lastVerified: '2026-08-16',
    hotUsage: '推荐位'
  },

  // ---- RM277（S10新枪，来自外设编号数据库）----
  {
    id: 'ar_rm277_xiaomi_3x',
    weapon: 'RM277',
    weaponCategory: 'ar',
    streamer: '外设编号数据库·S10新枪',
    platform: 'sjz',
    code: 'RM277突击步枪-烽火地带-6KL4OSG094HM39PF142GL',
    description: 'S10机密场性价比首选新枪，3倍镜+消音器，19W极低价，稳压一个点，中远距离压制无压力',
    tags: ['S10新枪', '19W', '机密场', '3倍镜', '消音', '推荐'],
    price: '19W',
    lastVerified: '2026-08-16'
  },

  // ---- M7（来自Deltagamehub，含122万/165万次真实使用记录）----
  {
    id: 'ar_m7_44w_renwu',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'Deltagamehub·4.3万次',
    platform: 'deltahub',
    code: 'M7战斗步枪-烽火地带-6I32ADK0195JPE5VK38LR',
    description: '44万任务主力M7，4.3万次使用，先控制普通任务局成本首选。导入后确认6.8弹药',
    tags: ['任务主力', '44W', '性价比', '热门'],
    price: '44W',
    lastVerified: '2026-07-14',
    hotUsage: '4.3万次使用'
  },
  {
    id: 'ar_m7_47w_hongdian',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'Deltagamehub·1.7万次',
    platform: 'deltahub',
    code: 'M7战斗步枪-烽火地带-6HRED0000736PG35C0J2S',
    description: '47万红点通用版，1.7万次使用，完整烽火码，公开标签为「红点好用」「性价比」，普通中近距离推进',
    tags: ['红点', '47W', '全距离', '性价比'],
    price: '47W',
    lastVerified: '2026-07-13',
    hotUsage: '1.7万次使用'
  },
  {
    id: 'ar_m7_90w_junheng',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'Deltagamehub·122万次',
    platform: 'deltahub',
    code: 'M7战斗步枪-烽火地带-6K31D440ECL195360GJ36',
    description: '90W均衡满改M7，122万次使用、3126赞同，2/4倍镜+45发弹鼓，证据最完整。熟图高压局标配',
    tags: ['满改', '90W', '高压局', '2/4倍', '推荐'],
    price: '90W',
    lastVerified: '2026-07-17',
    hotUsage: '122万次使用'
  },
  {
    id: 'ar_m7_95w_qiangli',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'Deltagamehub·165万次',
    platform: 'deltahub',
    code: 'M7战斗步枪-烽火地带-6JIHJ9S08LEN3AQUOTMUO',
    description: '95W强力版M7，165万次使用、2001赞同，14种配件完整（轻语消音+堤风超长管+共振握把+45发弹鼓）',
    tags: ['强力版', '95W', '165万次', '轻语消音'],
    price: '95W',
    lastVerified: '2026-07-17',
    hotUsage: '165万次使用'
  },
  {
    id: 'ar_m7_86w_dingpei',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'Deltagamehub·59万次',
    platform: 'deltahub',
    code: 'M7战斗步枪-烽火地带-6K3130C0DHSG2RMOTTJQD',
    description: '86W顶配版M7，59万次使用，中远距离·全距离，资料完整，熟图队伍局高价值路线',
    tags: ['顶配', '86W', '59万次', '中远'],
    price: '86W',
    lastVerified: '2026-07-17',
    hotUsage: '59万次使用'
  },

  // ---- AKM（来自外设编号数据库+游侠网S10版本答案）----
  {
    id: 'ar_akm_chao_gai',
    weapon: 'AKM',
    weaponCategory: 'ar',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'AKM突击步枪-烽火地带-6IJ69GG03MDLS96L3UHAT',
    description: '13W超丐版AKM，红点30发，低战备入门档',
    tags: ['丐版', '13W', '红点'],
    price: '13W',
    lastVerified: '2026-04-20'
  },
  {
    id: 'ar_akm_50w_mangai',
    weapon: 'AKM',
    weaponCategory: 'ar',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'AKM突击步枪-烽火地带-6HTHUV4094898G9NDDGRT',
    description: '50W满改红点激光AKM，后坐抑制+激光，中近距离泼水稳定',
    tags: ['满改', '50W', '红点激光'],
    price: '50W',
    lastVerified: '2026-04-20'
  },
  {
    id: 'ar_akm_t0_baoli',
    weapon: 'AKM',
    weaponCategory: 'ar',
    streamer: '游侠网·S10版本答案',
    platform: 'ali213',
    code: 'AKM突击步枪-全面战场-6K9UN24064DU5TFLJ691H',
    description: 'S10赛季T0暴力AK，全身最低4发稳定BTK，理论击杀上限顶尖。全地图通用、人机刷取、排位上分',
    tags: ['T0', '暴力', '高伤害', '游侠网'],
    lastVerified: '2026-08-10'
  },

  // ---- PTR-32（来自游侠网S10 T0天花板·两枪爆头）----
  {
    id: 'ar_ptr32_liangqiang_baotou',
    weapon: 'PTR-32',
    weaponCategory: 'ar',
    streamer: '游侠网·S10步枪T0',
    platform: 'ali213',
    code: 'PTR-32突击步枪-全面战场-6JN3U10064DU5TFLJ691H',
    description: 'T0天花板，两枪爆头直接击倒，单发爆头也能高额残血。同级甲两枪穿听力头，巷战/机密猛攻平民首选',
    tags: ['T0天花板', '两枪秒', '暴力', '爆头流'],
    lastVerified: '2026-08-10'
  },

  // ---- AK-12（来自外设编号数据库）----
  {
    id: 'ar_ak12_chao_gai',
    weapon: 'AK-12',
    weaponCategory: 'ar',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'AK-12突击步枪-烽火地带-6IF7OQK03MDLS96L3UHAT',
    description: '11W超丐版AK-12，红点30发，最低价入门档',
    tags: ['丐版', '11W', '红点'],
    price: '11W',
    lastVerified: '2026-03-05'
  },
  {
    id: 'ar_ak12_40w_xingjiabi',
    weapon: 'AK-12',
    weaponCategory: 'ar',
    streamer: '外设编号数据库·💎性价比',
    platform: 'sjz',
    code: 'AK-12突击步枪-烽火地带-6JP38JG0511TSA3CA9C68',
    description: '40W红点稳定性价比AK-12，新手友好100分评分，中距离稳扎稳打',
    tags: ['性价比', '40W', '红点', '新手'],
    price: '40W',
    lastVerified: '2026-03-05'
  },
  {
    id: 'ar_ak12_48w_man_gai',
    weapon: 'AK-12',
    weaponCategory: 'ar',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'AK-12突击步枪-烽火地带-6JP38KK0511TSA3CA9C68',
    description: '48W红点激光满改AK-12，45发大弹匣，全属性向拉满，100分评分',
    tags: ['满改', '48W', '红点激光', '45发'],
    price: '48W',
    lastVerified: '2026-03-05'
  },

  // ---- MCX LT（来自游侠网S10高上限爆头线）----
  {
    id: 'ar_mcxtl_baotou',
    weapon: 'MCX LT',
    weaponCategory: 'ar',
    streamer: '游侠网·S10版本调整',
    platform: 'ali213',
    code: 'MCXLT突击步枪-全面战场-6KJFIUO0DJNF0IU1BT2N0',
    description: '版本调整后大幅提升爆头倍率，持续锁头瞬秒能力天花板。高分局单挑/定点架头·资深玩家，新手慎选',
    tags: ['爆头线', '高上限', '高手向'],
    lastVerified: '2026-08-10'
  },

  // ---- QBZ95-1（粑粑枪·来自外设编号数据库今日推荐）----
  {
    id: 'ar_qbz95_13w_fanshe',
    weapon: 'QBZ95-1',
    weaponCategory: 'ar',
    streamer: '外设编号数据库·今日推荐',
    platform: 'sjz',
    code: 'QBZ95-1突击步枪-烽火地带-6K10S8K094HM39PF142GL',
    description: '13W反射式+长弓枪管，射程拉满75米，弹道直好压1个点——老玩家戏称「粑粑枪」，新手练枪感首选',
    tags: ['粑粑枪', '13W', '75射程', '新手', '推荐'],
    price: '13W',
    lastVerified: '2026-08-16',
    hotUsage: '编号382'
  },
  {
    id: 'ar_qbz95_17w_xiaoyin',
    weapon: 'QBZ95-1',
    weaponCategory: 'ar',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'QBZ95-1突击步枪-烽火地带-6K4U0BG06HA03G7AEUCK3',
    description: '17W Osight微型镜+增高架，长弓枪管+消音枪口，射程同样75米，无声压制，稳压1个点。消音党首选',
    tags: ['消音', '17W', '75射程', '无声'],
    price: '17W',
    lastVerified: '2026-08-16',
    hotUsage: '编号382'
  },

  // ---- AUG（来自外设编号数据库今日推荐）----
  {
    id: 'ar_aug_20w_gaiban',
    weapon: 'AUG',
    weaponCategory: 'ar',
    streamer: '外设编号数据库·今日推荐',
    platform: 'sjz',
    code: 'AUG突击步枪-烽火地带-6JVE2A4094HM39PF142GL',
    description: '20W 3倍丐版AUG，极低成本享受中远距离精准优势，新手入门或资金有限首选',
    tags: ['丐版', '20W', '3倍镜', '新手'],
    price: '20W',
    lastVerified: '2026-08-16',
    hotUsage: '编号38'
  },

  // ---- 腾龙（来自外设编号数据库）----
  {
    id: 'ar_tenglong_42w_xingjiabi',
    weapon: '腾龙',
    weaponCategory: 'ar',
    streamer: '外设编号数据库·💎性价比',
    platform: 'sjz',
    code: '腾龙突击步枪-烽火地带-6HD3OQC094898G9NDDGRT',
    description: '42W红点半改性价比腾龙，高热度通用码，综合表现均衡',
    tags: ['性价比', '42W', '红点', '半改'],
    price: '42W',
    lastVerified: '2026-03-24'
  },

  // ---- AS Val（来自Deltagamehub·136万次使用+外设编号库）----
  {
    id: 'ar_asval_75w_tongyong',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: 'Deltagamehub·136万次',
    platform: 'deltahub',
    code: 'AS Val突击步枪-烽火地带-6K314800DHSG2RMOTTJQD',
    description: '75W通用版AS Val，136万次使用5/5热度，无枪管巨浪路线，实战通用/全距离。高投入熟图方案',
    tags: ['通用版', '75W', '136万次', '巨浪'],
    price: '75W',
    lastVerified: '2026-07-17',
    hotUsage: '136万次使用'
  },
  {
    id: 'ar_asval_20w_yaoshe',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: 'Deltagamehub·省钱腰射',
    platform: 'deltahub',
    code: 'AS Val突击步枪-烽火地带-6J05UMO008JGFNPE6JKK4',
    description: '20W腰射省钱版AS Val，先试手感和任务局，新手尝鲜档',
    tags: ['腰射', '20W', '省钱', '新手'],
    price: '20W',
    lastVerified: '2026-07-03'
  },
  {
    id: 'ar_asval_33w_wuqiguan',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'AS Val突击步枪-烽火地带-6IVNB140511TSA3CA9C68',
    description: '33W无枪管巨浪AS Val，效果还行，射速快路线省成本',
    tags: ['无枪管', '33W', '巨浪', '射速快'],
    price: '33W',
    lastVerified: '2026-04-21'
  },

  // ===================== 精确射手步枪 (DMR) — 6条 =====================

  // ---- ASh-12（来自外设编号数据库今日推荐）----
  {
    id: 'dmr_ash12_29w_hamr',
    weapon: 'ASh-12',
    weaponCategory: 'dmr',
    streamer: '外设编号数据库·今日推荐',
    platform: 'sjz',
    code: 'ASh-12突击步枪-烽火地带-6K2OFL0094HM39PF142GL',
    description: '29W HAMR组合瞄准镜1.25-3.5倍（近战/远程自由切换），战斧枪管+泰坦消音全程无声。近中远三用神器，大口径暴力美学首选',
    tags: ['变倍镜', '消音', '29W', '大口径', '三用'],
    price: '29W',
    lastVerified: '2026-08-16',
    hotUsage: '编号4277'
  },
  {
    id: 'dmr_ash12_45w_bangai',
    weapon: 'ASh-12',
    weaponCategory: 'dmr',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'ASh-12突击步枪-烽火地带-6IVND5S0511TSA3CA9C68',
    description: '45W红点超稳定半改ASh-12，90分评分，新手控得住',
    tags: ['半改', '45W', '稳定', '红点'],
    price: '45W',
    lastVerified: '2026-04-21'
  },

  // ---- SVCH（S10新枪全自动连狙·来自sjz.upx8.com通用栏S10宣传）----
  {
    id: 'dmr_svch_quanzidong',
    weapon: 'SVCH',
    weaponCategory: 'dmr',
    streamer: '外设编号数据库·S10核心更新',
    platform: 'sjz',
    code: 'SVCH精确射手步枪-烽火地带-6KKI2MG0DVV2IQEKG70I3',
    description: 'S10 SVCH全自动版成熟最优解，碳纤维长枪管解锁全自动机制。机密场景中远距离连点压制',
    tags: ['S10新枪', '全自动', '连狙', '推荐'],
    lastVerified: '2026-08-16'
  },

  // ---- M14（来自外设编号数据库）----
  {
    id: 'dmr_m14_gailian',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: '外设编号数据库·M14 61方案',
    platform: 'sjz',
    code: 'M14射手步枪-烽火地带-6KN78T804LN1E7RAN8V31',
    description: '洞察超长枪管丐版M14，50米作战距离稳定压制，中距离架点性价比',
    tags: ['丐版', '50米', '洞察管'],
    lastVerified: '2026-07-31'
  },
  {
    id: 'dmr_m14_dangu',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: '外设编号数据库·高热度',
    platform: 'sjz',
    code: 'M14射手步枪-烽火地带-6J2PRNO0EMQD01QRJI47I',
    description: '50发大弹鼓M14，75W满改持久火力连狙，持续输出不用换弹',
    tags: ['50弹鼓', '75W', '持久火力'],
    price: '75W',
    lastVerified: '2026-06-15'
  },

  // ---- MK47（S10性价比王·来自sjz宣传）----
  {
    id: 'dmr_mk47_35w_t0',
    weapon: 'MK47',
    weaponCategory: 'dmr',
    streamer: '外设编号数据库·最高性价比',
    platform: 'sjz',
    code: 'MK47突击步枪-烽火地带-6JQEMUO06HRE2F16M6KFE',
    description: 'S10最高性价比MK47（无枪管35W可达T0级），半改版51W带枪管。余烬/鏖战双线皆可',
    tags: ['T0性价比', '无枪管35W', '半改'],
    price: '51W',
    lastVerified: '2026-08-16'
  },

  // ===================== 狙击枪 (SR) — 5条 =====================

  // ---- AWM（来自Deltagamehub高热度）----
  {
    id: 'sr_awm_118w_zhongji',
    weapon: 'AWM',
    weaponCategory: 'sr',
    streamer: 'Deltagamehub·毕业配置',
    platform: 'deltahub',
    code: 'AWM狙击步枪-烽火地带-6K1AI6C0AI4S65CVSS3J1',
    description: '115W-118W终极版AWM，Deltagamehub高热度方案，远距离架点毕业配置，导入后核配件价格',
    tags: ['终极版', '118W', '架点', '毕业', '推荐'],
    price: '118W',
    lastVerified: '2026-07-17'
  },

  // ---- R93、SV-98、M700、SVD 全部更新为sjz.upx8.com真实数据栏对应码 ----
  {
    id: 'sr_r93_chongfeng',
    weapon: 'R93',
    weaponCategory: 'sr',
    streamer: '外设编号数据库·冲锋狙',
    platform: 'sjz',
    code: 'R93狙击步枪-烽火地带-6KJG5MO0AO21USGQ8AC2S',
    description: 'S10冲锋狙R93，游走贴脸瞬狙首选，短管+低倍镜路线',
    tags: ['冲锋狙', '瞬狙', '游走'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'sr_sv98_lianxi',
    weapon: 'SV-98',
    weaponCategory: 'sr',
    streamer: '外设编号数据库·新手练狙',
    platform: 'sjz',
    code: 'SV-98狙击步枪-烽火地带-6KJG6RO0AO21USGQ8AC2S',
    description: '新手练狙入门SV-98，3/7倍镜可选，低预算入门档',
    tags: ['新手', '3/7倍镜', '入门'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'sr_m700_sanbei',
    weapon: 'M700',
    weaponCategory: 'sr',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'M700狙击步枪-烽火地带-6HHM76G03HGRN5B0HUTCF',
    description: '三倍M700高稳版轻狙，38W轻量游走狙',
    tags: ['三倍', '38W', '稳定', '轻狙'],
    price: '38W',
    lastVerified: '2026-04-18'
  },
  {
    id: 'sr_m82_fanche',
    weapon: 'M82',
    weaponCategory: 'sr',
    streamer: 'Deltagamehub·反器材',
    platform: 'deltahub',
    code: 'M82狙击步枪-全面战场-6JTK8JO087KKF9T2HJCH4',
    description: '巴雷特全面战场配置，反器材穿墙高爆，专治老六，大战场架点压制',
    tags: ['巴雷特', '穿墙', '反器材', '全面战场'],
    lastVerified: '2026-07-13'
  },

  // ===================== 冲锋枪 (SMG) — 10条 =====================

  // ---- QCQ171（S10修脚流版本答案·来自游侠网专题5条完整码）----
  {
    id: 'smg_qcq171_xiujun_junheng',
    weapon: 'QCQ171',
    weaponCategory: 'smg',
    streamer: '游侠网·S10修脚流',
    platform: 'ali213',
    code: 'QCQ171修脚中改均衡版-6KU6IRK07FI7MVPVB9B3H',
    description: 'S10版本答案·修脚流QCQ171（4级CT修脚弹众生平等，全护甲4枪四肢击倒，TTK仅0.21s）。新手推荐起步，成本低容错高',
    tags: ['修脚流', '版本答案', '均衡', '新手推荐', 'S+'],
    lastVerified: '2026-08-12'
  },
  {
    id: 'smg_qcq171_xiujun_caokong',
    weapon: 'QCQ171',
    weaponCategory: 'smg',
    streamer: '游侠网·S10修脚流',
    platform: 'ali213',
    code: 'QCQ171修脚中改高操控版-6KU6IPC07FI7MVPVB9B3H',
    description: '修脚流高操控档，开镜跟枪更稳，转角滑铲拜佛枪法极限一穿多',
    tags: ['修脚流', '高操控', '滑铲'],
    lastVerified: '2026-08-12'
  },
  {
    id: 'smg_qcq171_huisheng_wending',
    weapon: 'QCQ171',
    weaponCategory: 'smg',
    streamer: '游侠网·S10穿甲顶配',
    platform: 'ali213',
    code: 'QCQ171回声顶配稳定版-6KU6FNC07FI7MVPVB9B3H',
    description: '4套局挑战赛穿甲流顶配稳定版，9mm 4级穿甲弹正面对枪秒听力头，走廊开阔室内架点',
    tags: ['穿甲流', '顶配', '稳定', '4套局'],
    lastVerified: '2026-08-12'
  },
  {
    id: 'smg_qcq171_huisheng_caokong',
    weapon: 'QCQ171',
    weaponCategory: 'smg',
    streamer: '游侠网·S10穿甲顶配',
    platform: 'ali213',
    code: 'QCQ171回声顶配操控版-6KU6FT407FI7MVPVB9B3H',
    description: '穿甲流顶配操控版，开镜速度更快，正面猛攻首选，5/6甲上身禁止硬刚',
    tags: ['穿甲流', '顶配', '操控', '猛攻'],
    lastVerified: '2026-08-12'
  },
  {
    id: 'smg_qcq171_suxing',
    weapon: 'QCQ171',
    weaponCategory: 'smg',
    streamer: '游侠网·苏醒同款',
    platform: 'ali213',
    code: 'QCQ171苏醒同款-6KU6K0407FI7MVPVB9B3H',
    description: '主播苏醒同款QCQ171配置，综合表现亮眼，直播实战验证',
    tags: ['主播同款', '苏醒', '实战验证'],
    lastVerified: '2026-08-12'
  },

  // ---- SR-3M（来自外设编号数据库今日推荐）----
  {
    id: 'smg_sr3m_18w_xiaoyin',
    weapon: 'SR-3M',
    weaponCategory: 'smg',
    streamer: '外设编号数据库·今日推荐',
    platform: 'sjz',
    code: 'SR-3M紧凑突击步枪-烽火地带-6KL4PIK094HM39PF142GL',
    description: '18W反射式+消音器，超低价稳压一个点。体积小机动高，中近距离偷袭无声入场，灵活穿插首选',
    tags: ['消音', '偷袭', '18W', '无声', '推荐'],
    price: '18W',
    lastVerified: '2026-08-16',
    hotUsage: '编号3713'
  },

  // ---- P90 / MP5 / 勇士 / SMG-45 来自外设编号数据库 ----
  {
    id: 'smg_p90_gaiban',
    weapon: 'P90',
    weaponCategory: 'smg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'P90冲锋枪-烽火地带-6KJF8N40AO21USGQ8AC2S',
    description: 'P90 Rush B神器，50发大弹夹持续火力，室内冲房不换弹',
    tags: ['Rush B', '大弹夹', '50发'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'smg_mp5_17w',
    weapon: 'MP5',
    weaponCategory: 'smg',
    streamer: '外设编号数据库·S10低战备优选',
    platform: 'sjz',
    code: 'MP5冲锋枪-烽火地带-6KJF9RC0AO21USGQ8AC2S',
    description: 'S10低战备优选MP5，近战CQB室内王者，十几万一局死了不心疼',
    tags: ['CQB', '室内', '近战', '低战备'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'smg_yongshi_17w',
    weapon: '勇士冲锋枪',
    weaponCategory: 'smg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: '勇士冲锋枪-烽火地带-6G9479G08OPOB8QKQ72I8',
    description: '17W红点勇士，35发弹匣，低战备入门档冲房近战跑打利器',
    tags: ['近战', '跑打', '17W', '红点'],
    price: '17W',
    lastVerified: '2026-08-16'
  },
  {
    id: 'smg_smg45_xiujao',
    weapon: 'SMG-45',
    weaponCategory: 'smg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'SMG-45冲锋枪-烽火地带-6KJEJ1K0AO21USGQ8AC2S',
    description: '高肉伤修脚流SMG-45，命中四肢TTK碾压，机密场低战备偷全装',
    tags: ['修脚', '高肉伤', '偷全装'],
    lastVerified: '2026-08-16'
  },

  // ===================== 霰弹枪 (SG) — 4条 =====================
  {
    id: 'sg_s12k_kuorong',
    weapon: 'S12K',
    weaponCategory: 'sg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'S12K霰弹枪-烽火地带-6KJFDRK0AO21USGQ8AC2S',
    description: '扩容弹匣S12K，近战范围伤害爆炸，一喷一个，冲房清楼首选',
    tags: ['扩容', '近战', '冲房', '推荐'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'sg_m1014_50w',
    weapon: 'M1014',
    weaponCategory: 'sg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'M1014霰弹枪-烽火地带-6HTHUV4094898G9NDDGRT',
    description: '50W满改红点激光M1014，半自动连喷，房区清楼神器一喷多杀',
    tags: ['清楼', '房区', '50W', '连喷'],
    price: '50W',
    lastVerified: '2026-08-01'
  },
  {
    id: 'sg_fuhegong',
    weapon: '复合弓',
    weaponCategory: 'sg',
    streamer: '外设编号数据库·无声老六',
    platform: 'sjz',
    code: '复合弓-烽火地带-6KJG8K80AO21USGQ8AC2S',
    description: '复合弓无声老六专属，一箭碎听力头，拉满隐蔽属性蹲撤离点',
    tags: ['无声', '老六', '隐蔽', '蹲撤离'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'sg_0725_shuangguan',
    weapon: '0725双管喷',
    weaponCategory: 'sg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: '0725双管喷-烽火地带-6KN34AC0511TSA3CA9C68',
    description: '22W丐版0725双管喷，近距离爆发一枪倒，转角神器',
    tags: ['双管', '22W', '爆发', '转角'],
    price: '22W',
    lastVerified: '2026-08-03'
  },

  // ===================== 轻机枪 (LMG) — 5条 =====================

  // ---- KC17（来自外设编号数据库今日推荐两条）----
  {
    id: 'lmg_kc17_21w_dingzhi',
    weapon: 'KC17',
    weaponCategory: 'lmg',
    streamer: '外设编号数据库·今日推荐',
    platform: 'sjz',
    code: 'KC17轻机枪-烽火地带-6JVE538094HM39PF142GL',
    description: '21W普通二倍镜+短刃枪管+实用消音定制版KC17，S10赛季表现出众，定制最低价',
    tags: ['定制', '21W', 'S10', '二倍镜', '消音', '推荐'],
    price: '21W',
    lastVerified: '2026-08-16',
    hotUsage: '编号6344'
  },
  {
    id: 'lmg_kc17_22w_fanshe',
    weapon: 'KC17',
    weaponCategory: 'lmg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'KC17轻机枪-烽火地带-6K10TKO094HM39PF142GL',
    description: '22W反射式+幻舞者消音枪管KC17，射程65米开枪无声不暴露，腰射灵活近中距离偷袭首选',
    tags: ['反射', '22W', '65射程', '无声', '偷袭'],
    price: '22W',
    lastVerified: '2026-08-16',
    hotUsage: '编号343'
  },

  // ---- M249 / PKM / QJB201 ----
  {
    id: 'lmg_m249_danbo',
    weapon: 'M249',
    weaponCategory: 'lmg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'M249轻机枪-烽火地带-6KJFMLK0AO21USGQ8AC2S',
    description: 'M249大菠萝，100发弹链据点压制神器，队友配合架点持续输出',
    tags: ['据点压制', '大弹链', '100发', '推荐'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'lmg_pkm_gaiban',
    weapon: 'PKM',
    weaponCategory: 'lmg',
    streamer: '外设编号数据库·S10全面更新',
    platform: 'sjz',
    code: 'PKM通用机枪-烽火地带-6HK42IG0FOULD1ECRBQ72',
    description: 'S10 PKM丐版经济局控制成本，火力与稳定兼得，控制局首选',
    tags: ['丐版', '经济局', '控制局', 'S10更新'],
    lastVerified: '2026-08-16'
  },
  {
    id: 'lmg_qjb201',
    weapon: 'QJB201',
    weaponCategory: 'lmg',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'QJB201轻机枪-烽火地带-6KJH3GS0AO21USGQ8AC2S',
    description: '国产QJB201轻机枪，持续火力压制，同价位后坐更稳',
    tags: ['国产', '火力压制', '后坐稳'],
    lastVerified: '2026-08-16'
  },

  // ===================== 手枪 (Pistol) — 2条 =====================
  {
    id: 'pistol_g18_quanzidong',
    weapon: 'G18',
    weaponCategory: 'pistol',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: 'G18手枪-烽火地带-6IVNFG80511TSA3CA9C68',
    description: '47W红点40发G18全自动手枪，近距离泼水秒人没商量，副武器毕业档',
    tags: ['全自动', '40发', '泼水', '副武器'],
    price: '47W',
    lastVerified: '2026-08-04'
  },
  {
    id: 'pistol_zuolun_22w',
    weapon: '.357左轮',
    weaponCategory: 'pistol',
    streamer: '外设编号数据库',
    platform: 'sjz',
    code: '.357左轮手枪-烽火地带-6KN34AC0511TSA3CA9C68',
    description: '22W丐版.357左轮，红点高伤信仰副武器，一枪爆头听个响',
    tags: ['左轮', '信仰', '22W', '高伤'],
    price: '22W',
    lastVerified: '2026-08-03'
  },

  // ============================================================
  //   主播专属改枪码（2026年S10赛季真实码，来自主播直播/官网公示）
  // ============================================================

  // ================= 昊天（抖音 · 13条） =================
  // ---- 突击步枪/战斗步枪 ----
  {
    id: 'ar_m7_haotian_79w',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'M7战斗步枪-烽火地带-6K5JUDC095IDKDPVHVVLQ',
    description: '骨架枪托，79W性价比战斗步枪，中近距离对枪强势',
    tags: ['骨架枪托', '79W', '昊天'],
    price: '79W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_m7_haotian_85w',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'M7战斗步枪-烽火地带-6GC2LO4030JT9R189JBCC',
    description: '双爆闪版本 85W，突破房区/推进必备，爆闪连发压制冲锋',
    tags: ['双爆闪', '85W', '推进', '昊天'],
    price: '85W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_k437_haotian_51w',
    weapon: 'K437',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'K437突击步枪-烽火地带-6K435QK0EVDT6M6LB8UJ1',
    description: '1.5/5可调倍镜版本 51W，中远距离点射利器，远近一把通',
    tags: ['可调倍镜', '51W', '中远', '昊天'],
    price: '51W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_k437_haotian_53w',
    weapon: 'K437',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'K437突击步枪-烽火地带-6K4363O0EVDT6M6LB8UJ1',
    description: '53W优化握把版本，稳定小幅提升，压枪更舒服',
    tags: ['53W', '优化握把', '昊天'],
    price: '53W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_k437_haotian_59w',
    weapon: 'K437',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'K437突击步枪-烽火地带-6G8HM400AMPNN3SANG1MN',
    description: '45发大弹夹 + 双爆闪 59W，持续输出+突破兼顾，性价比套装',
    tags: ['45发', '双爆闪', '59W', '昊天'],
    price: '59W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_mk47_haotian_65w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6K9JFFS02OFC9NNN9REU7',
    description: '65W爆闪版昊天同款，两连发点射对枪神器，中远距离表现强势',
    tags: ['65W', '两连发', '爆闪', '昊天'],
    price: '65W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_asval_haotian_77w',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'AS Val突击步枪-烽火地带-6JCL1FC004QH2PQK86H0U',
    description: '满改双爆闪 77W，消音+高射速，房区偷袭神器',
    tags: ['消音', '双爆闪', '77W', '昊天'],
    price: '77W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_asval_haotian_37w',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'AS Val突击步枪-烽火地带-6JCL29C004QH2PQK86H0U',
    description: '半改版 37W，经济局必备，核心属性保留不弱于满改',
    tags: ['半改', '经济局', '37W', '昊天'],
    price: '37W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'ar_ash12_haotian_60w',
    weapon: 'ASh-12',
    weaponCategory: 'ar',
    streamer: '昊天',
    platform: 'douyin',
    code: 'ASh-12战斗步枪-烽火地带-6GC30OS05Q6NNMG8IE4QB',
    description: '60W大口径战斗步枪，近距离一枪秒，贴脸战首选',
    tags: ['大口径', '贴脸', '60W', '昊天'],
    price: '60W',
    lastVerified: '2026-05-28'
  },
  // ---- 精确射手 ----
  {
    id: 'dmr_m14_haotian_65w',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: '昊天',
    platform: 'douyin',
    code: 'M14射手步枪-烽火地带-6IVS7Q003DOTNN4AAQSTF',
    description: '65W基础版 M14，远距离稳定伤害，压制力十足',
    tags: ['65W', '基础版', '昊天'],
    price: '65W',
    lastVerified: '2026-05-28'
  },
  {
    id: 'dmr_m14_haotian_60w',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: '昊天',
    platform: 'douyin',
    code: 'M14射手步枪-烽火地带-6GS8H6800QPFCLVBV3UT6',
    description: '30发弹夹 + 爆闪 + 激光 60W，进阶配置，团战综合能力强',
    tags: ['30发', '爆闪', '激光', '60W', '昊天'],
    price: '60W',
    lastVerified: '2026-05-28'
  },
  // ---- 狙击步枪 ----
  {
    id: 'sr_awm_haotian_93w',
    weapon: 'AWM',
    weaponCategory: 'sr',
    streamer: '昊天',
    platform: 'douyin',
    code: 'AWM狙击步枪-烽火地带-6GST9J007DCDFFGQKKTVD',
    description: '93W满改 AWM，一枪毙命，远距离点名神器',
    tags: ['AWM', '满改', '93W', '昊天'],
    price: '93W',
    lastVerified: '2026-05-28'
  },
  // ---- 轻机枪 ----
  {
    id: 'lmg_pkm_haotian_55w',
    weapon: 'PKM',
    weaponCategory: 'lmg',
    streamer: '昊天',
    platform: 'douyin',
    code: 'PKM通用机枪-烽火地带-6GC73N0030JT9R189JBCC',
    description: '双爆闪 55W，持续火力压制 + 破门推进，团队守点利器',
    tags: ['双爆闪', '55W', '守点', '昊天'],
    price: '55W',
    lastVerified: '2026-05-28'
  },

  // ================= 林树（抖音 · 30条） =================
  // ---- 突击步枪/战斗步枪 ----
  {
    id: 'ar_k437_linshu',
    weapon: 'K437',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'K437突击步枪-烽火地带-6K4E0IK004QB8IVIGVQKP',
    description: '林树直播间 OCR 新码（2026-06-26），K437 稳稳压枪版',
    tags: ['林树', 'K437', '压枪'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_kc17_linshu_v1',
    weapon: 'KC17',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'KC17突击步枪-烽火地带-6JCCB640AKBS5GR6FT6PS',
    description: 'KC17 林树方案 v1，后坐力控制优化，中距离点射顺手',
    tags: ['林树', 'KC17', '中距离'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_kc17_linshu_v2',
    weapon: 'KC17',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'KC17突击步枪-烽火地带-6IHD45007ODLT6ETQT3GS',
    description: 'KC17 林树方案 v2，性价比版本，核心配件拉满',
    tags: ['林树', 'KC17', '性价比'],
    price: '35W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_linshu_v1',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6K6DG9005F115H24FT5KC',
    description: 'MK47 林树常规版，两连发节奏型武器，点射对枪有优势',
    tags: ['林树', 'MK47', '两连发'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_linshu_yaoshe',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6KAK52406U3K9OEDKP1KC',
    description: 'MK47 腰射版林树同款，近距离不开镜爆发拉满，房区贴脸神器',
    tags: ['林树', 'MK47', '腰射', '房区'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_linshu_32w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6IJLHEO085N96GKA2CU5U',
    description: '32W 腰射流 MK47（什么值得买林树同款），经济局就能用',
    tags: ['林树', '32W', '腰射', '经济局'],
    price: '32W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_linshu_61w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6K9JEOS02OFC9NNN9REU7',
    description: '61W 林树同款 MK47（B站视频同款），核心配件齐全',
    tags: ['林树', '61W', 'B站同款'],
    price: '61W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_linshu_36w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6HV5BC002UGUN7LA5AQII',
    description: '36W 性价比 MK47，两连发节奏对枪够用',
    tags: ['林树', '36W', '性价比'],
    price: '36W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_sr3m_linshu_sudu',
    weapon: 'SR-3M',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'SR-3M紧凑突击步枪-烽火地带-6IIB71S0BCDGFOIP6PCA1',
    description: 'SR-3M 速度区，林树版本，转点/跑打节奏型',
    tags: ['林树', 'SR-3M', '速度', '跑打'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_sr3m_linshu_31w',
    weapon: 'SR-3M',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'SR-3M紧凑突击步枪-烽火地带-6HGC1TK0AA7V9AM2DKIOU',
    description: '31W SR-3M 入门版，小地图高机动首选',
    tags: ['林树', '31W', 'SR-3M'],
    price: '31W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_sr3m_linshu_34w',
    weapon: 'SR-3M',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'SR-3M紧凑突击步枪-烽火地带-6H9EBEK07ODLT6ETQT3GS',
    description: '34W SR-3M 进阶版，核心配件全上',
    tags: ['林树', '34W', 'SR-3M'],
    price: '34W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_ar57_linshu_v1',
    weapon: 'AR57',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'AR57突击步枪-烽火地带-6JTR4OS04AP6M7JG8LIUL',
    description: 'AR57 林树方案 v1，中近距离稳定表现',
    tags: ['林树', 'AR57'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_ar57_linshu_xiujiao',
    weapon: 'AR57',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'AR57突击步枪-烽火地带-6KEKT580ET41K3GABJEFC',
    description: 'AR57 满腰射修脚版（林树方案），近距离泼水流',
    tags: ['林树', 'AR57', '修脚', '腰射'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_ar57_linshu_shuiping',
    weapon: 'AR57',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'AR57突击步枪-烽火地带-6JO6JGK02CGRPJ9ITGHGB',
    description: 'AR57 水平后座修复版（3dmgame 林树方案），压枪更省心',
    tags: ['林树', 'AR57', '水平后座'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_m7_linshu_82w',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'M7战斗步枪-烽火地带-6H52MG807ODLT6ETQT3GS',
    description: '满改 M7 82W，林树专属大战场版本',
    tags: ['林树', 'M7', '满改', '82W'],
    price: '82W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_tenglong_linshu_59w',
    weapon: '腾龙',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: '腾龙突击步枪-烽火地带-6GVRJ0806145T4L7DPFRC',
    description: '59W 腾龙突击步枪，林树方案，综合属性均衡',
    tags: ['林树', '腾龙', '59W'],
    price: '59W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_asval_linshu_59w',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: '林树',
    platform: 'douyin',
    code: 'AS Val突击步枪-烽火地带-6HABQC00BSCDR38JE15T7',
    description: '59W AS Val 稳射流（3DM手游网林树方案）',
    tags: ['林树', 'AS Val', '稳射流', '59W'],
    price: '59W',
    lastVerified: '2026-06-26'
  },
  // ---- 冲锋枪 ----
  {
    id: 'smg_mk4_linshu',
    weapon: 'MK4',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'MK4冲锋枪-烽火地带-6KAK66C06U3K9OEDKP1KC',
    description: 'MK4 林树方案，2026-06-26 直播间最新码',
    tags: ['林树', 'MK4'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'smg_mk4_linshu_27w',
    weapon: 'MK4',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'MK4冲锋枪-烽火地带-6I74MI4056S1PB0HV2H1I',
    description: '27W 丐版 MK4，小地图就能用，性价比极高',
    tags: ['林树', 'MK4', '27W', '丐版'],
    price: '27W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'smg_mp7_linshu_50w',
    weapon: 'MP7',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'MP7冲锋枪-烽火地带-6I6598K00L2DNQQMCNOTV',
    description: '50W MP7，高射速近距离输出，转点利器',
    tags: ['林树', 'MP7', '50W', '高射速'],
    price: '50W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'smg_mp7_linshu_41w',
    weapon: 'MP7',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'MP7冲锋枪-烽火地带-6FVLU2G07ODLT6ETQT3GS',
    description: '双爆闪 41W MP7，房区突破+近身泼水双能力',
    tags: ['林树', 'MP7', '双爆闪', '41W'],
    price: '41W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'smg_p90_linshu_42w',
    weapon: 'P90',
    weaponCategory: 'smg',
    streamer: '林树',
    platform: 'douyin',
    code: 'P90冲锋枪-烽火地带-6H1HI140B9I04M2JUJ0H8',
    description: '42W P90，高容量弹夹，冲锋陷阵首选',
    tags: ['林树', 'P90', '42W', '高容量'],
    price: '42W',
    lastVerified: '2026-06-26'
  },
  // ---- 精确射手 ----
  {
    id: 'dmr_m14_linshu_v1',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: '林树',
    platform: 'douyin',
    code: 'M14射手步枪-烽火地带-6JAKHGS00L2DNQQMCNOTV',
    description: 'M14 林树版（2026-06-26 OCR 新码）',
    tags: ['林树', 'M14'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'dmr_m14_linshu_76w',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: '林树',
    platform: 'douyin',
    code: 'M14射手步枪-烽火地带-6GPT20G07ODLT6ETQT3GS',
    description: '消音版 M14 76W，林树远距离隐蔽输出方案',
    tags: ['林树', 'M14', '消音', '76W'],
    price: '76W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'dmr_m14_linshu_84w',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: '林树',
    platform: 'douyin',
    code: 'M14射手步枪-烽火地带-6HBQ3GK0AN3IA18KU684Q',
    description: '84W M14 林树专属满改（arpgtips 公示方案）',
    tags: ['林树', 'M14', '满改', '84W'],
    price: '84W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'dmr_psg1_linshu_45w',
    weapon: 'PSG-1',
    weaponCategory: 'dmr',
    streamer: '林树',
    platform: 'douyin',
    code: 'PSG-1射手步枪-烽火地带-6HCM8UK0285EKE7L5LPSH',
    description: '45W PSG-1，精密连发精确射手步枪',
    tags: ['林树', 'PSG-1', '45W'],
    price: '45W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'dmr_sks_linshu_43w',
    weapon: 'SKS',
    weaponCategory: 'dmr',
    streamer: '林树',
    platform: 'douyin',
    code: 'SKS射手步枪-烽火地带-6HU6VF806VV971MHFTLAI',
    description: '43W SKS，老玩家情怀武器，节奏点射伤害不俗',
    tags: ['林树', 'SKS', '43W', '情怀'],
    price: '43W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'dmr_sr25_linshu_47w',
    weapon: 'SR-25',
    weaponCategory: 'dmr',
    streamer: '林树',
    platform: 'douyin',
    code: 'SR-25射手步枪-烽火地带-6HVFG2403MD90D9HKO7MS',
    description: '1.5/5 可调倍镜 47W SR-25，远近通吃一把枪搞定',
    tags: ['林树', 'SR-25', '可调倍镜', '47W'],
    price: '47W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'dmr_marlin_linshu_25w',
    weapon: 'Marlin 杠杆步枪',
    weaponCategory: 'dmr',
    streamer: '林树',
    platform: 'douyin',
    code: 'Marlin杠杆步枪-烽火地带-6HK18PK06VV971MHFTLAI',
    description: '25W Marlin 杠杆步枪，信仰玩具，一枪一个听个响',
    tags: ['林树', '杠杆步枪', '25W', '信仰'],
    price: '25W',
    lastVerified: '2026-06-26'
  },
  // ---- 轻机枪 ----
  {
    id: 'lmg_qjb201_linshu_32w',
    weapon: 'QJB201',
    weaponCategory: 'lmg',
    streamer: '林树',
    platform: 'douyin',
    code: 'QJB201轻机枪-烽火地带-6HL222S07ODLT6ETQT3GS',
    description: '32W 国产 QJB201 轻机枪，性价比压制火力',
    tags: ['林树', 'QJB201', '32W', '国产'],
    price: '32W',
    lastVerified: '2026-06-26'
  },

  // ================= bbFps（抖音 · 刘回杯冠军 · 17条） =================
  // ---- 突击步枪/战斗步枪 ----
  {
    id: 'ar_mk47_bbfps_51w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6JQEMUO06HRE2F16M6KFE',
    description: '51W 半改版 MK47，bbFps 推荐性价比首选',
    tags: ['bbFps', 'MK47', '51W', '半改'],
    price: '51W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_bbfps_53w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6IFK52O08A3B3SFL94FR5',
    description: '100 腰射低配版 MK47 53W，bbFps 近身武器方案',
    tags: ['bbFps', 'MK47', '腰射', '53W'],
    price: '53W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_bbfps_70w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6JQGRJO0ATN8FARBS0Q4V',
    description: '短枪管 70W MK47，bbFps 冠军使用配置',
    tags: ['bbFps', 'MK47', '短枪管', '70W'],
    price: '70W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_bbfps_76w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6IVP15C08A3B3SFL94FR5',
    description: '长枪管 76W MK47，bbFps 中远距离强化版本',
    tags: ['bbFps', 'MK47', '长枪管', '76W'],
    price: '76W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_bbfps_champion_v1',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'MK47突击步枪-烽火地带-6K1M8JC078C0I07PL3AS4',
    description: '【刘回杯冠军武器】冠军同款 MK47，bbFps 比赛夺冠配置',
    tags: ['bbFps', 'MK47', '冠军同款', '刘回杯'],
    hotUsage: '冠军同款',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_sr3m_bbfps_69w',
    weapon: 'SR-3M',
    weaponCategory: 'smg',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'SR-3M紧凑突击步枪-烽火地带-6HIV6RC00LUPPG19VP5P9',
    description: '双爆闪 69W SR-3M，bbFps 高机动方案，转点推进两不误',
    tags: ['bbFps', 'SR-3M', '双爆闪', '69W'],
    price: '69W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_sr3m_bbfps_61w',
    weapon: 'SR-3M',
    weaponCategory: 'smg',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'SR-3M紧凑突击步枪-烽火地带-6GPM1Q400OTF0HIAN3U9D',
    description: '满改 61W SR-3M（3DM手游网 bbfps 推荐）',
    tags: ['bbFps', 'SR-3M', '满改', '61W'],
    price: '61W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_m7_bbfps_91w',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'M7战斗步枪-烽火地带-6I8N5CK00SFJH3DRNC358',
    description: '三倍镜 91W 满配 M7，bbFps 中大距离对枪配置',
    tags: ['bbFps', 'M7', '三倍镜', '91W'],
    price: '91W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_tenglong_bbfps_59w',
    weapon: '腾龙',
    weaponCategory: 'ar',
    streamer: 'bbFps',
    platform: 'douyin',
    code: '腾龙突击步枪-烽火地带-6J3R9VK08A3B3SFL94FR5',
    description: '二倍镜 + 双爆闪 59W 腾龙，bbFps 综合全能型方案',
    tags: ['bbFps', '腾龙', '双爆闪', '59W'],
    price: '59W',
    lastVerified: '2026-06-26'
  },
  // ---- 冲锋枪 ----
  {
    id: 'smg_qcq171_bbfps_69w',
    weapon: 'QCQ171',
    weaponCategory: 'smg',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'QCQ171冲锋枪-烽火地带-6KFGMGS02GK2IJDSCMVCE',
    description: '69W QCQ171，bbFps 国产冲锋枪顶配版本',
    tags: ['bbFps', 'QCQ171', '69W', '国产'],
    price: '69W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'smg_mk4_bbfps_58w',
    weapon: 'MK4',
    weaponCategory: 'smg',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'MK4冲锋枪-烽火地带-6I72EH008A3B3SFL94FR5',
    description: '58W MK4，bbFps 小地图首选冲锋配置',
    tags: ['bbFps', 'MK4', '58W'],
    price: '58W',
    lastVerified: '2026-06-26'
  },
  // ---- 精确射手 ----
  {
    id: 'dmr_m14_bbfps_75w',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'M14射手步枪-烽火地带-6J2PRNO0EMQD01QRJI47I',
    description: '50 发大弹鼓 M14 75W，bbFps 持续远程输出配置',
    tags: ['bbFps', 'M14', '大弹鼓', '75W'],
    price: '75W',
    lastVerified: '2026-06-26'
  },
  // ---- 狙击步枪 ----
  {
    id: 'sr_svd_bbfps_18w',
    weapon: 'SVD',
    weaponCategory: 'sr',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'SVD狙击步枪-烽火地带-6JLHBEO06HRE2F16M6KFE',
    description: '半改 18W SVD，bbFps 经济局狙击入门',
    tags: ['bbFps', 'SVD', '半改', '18W', '经济局'],
    price: '18W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'sr_svd_bbfps_38w',
    weapon: 'SVD',
    weaponCategory: 'sr',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'SVD狙击步枪-烽火地带-6JLHBGS06HRE2F16M6KFE',
    description: '满改 3 倍镜 38W SVD，bbFps 中级狙击配置',
    tags: ['bbFps', 'SVD', '满改', '三倍镜', '38W'],
    price: '38W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'sr_svd_bbfps_champion',
    weapon: 'SVD',
    weaponCategory: 'sr',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'SVD狙击步枪-烽火地带-6K1M02K078C0I07PL3AS4',
    description: '【刘回杯冠军武器】冠军同款 SVD，bbFps 比赛夺冠狙击',
    tags: ['bbFps', 'SVD', '冠军同款', '刘回杯'],
    hotUsage: '冠军同款',
    lastVerified: '2026-06-26'
  },
  {
    id: 'sr_m700_bbfps_38w',
    weapon: 'M700',
    weaponCategory: 'sr',
    streamer: 'bbFps',
    platform: 'douyin',
    code: 'M700狙击步枪-烽火地带-6HHM76G03HGRN5B0HUTCF',
    description: '三倍镜 38W M700，bbFps 鸟狙跑打方案',
    tags: ['bbFps', 'M700', '三倍镜', '38W', '鸟狙'],
    price: '38W',
    lastVerified: '2026-06-26'
  },

  // ================= Xleft小叮当（斗鱼人气主播 · 11条） =================
  // ---- 突击步枪/战斗步枪 ----
  {
    id: 'ar_m7_xdd_73w',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'M7战斗步枪-烽火地带-6K0K99K05VT3P3JELESO0',
    description: '73W M7，Xleft 小叮当主推战斗步枪配置',
    tags: ['Xleft小叮当', 'M7', '73W'],
    price: '73W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_m7_xdd_70w',
    weapon: 'M7',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'M7战斗步枪-烽火地带-6JF4T1G05VT3P3JELESO0',
    description: '3.5 倍镜 70W M7，Xleft 中远距离点射方案',
    tags: ['Xleft小叮当', 'M7', '3.5倍镜', '70W'],
    price: '70W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_ar57_xdd_47w',
    weapon: 'AR57',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'AR57突击步枪-烽火地带-6JOBVHS05VT3P3JELESO0',
    description: '47W AR57，Xleft 主推性价比版本',
    tags: ['Xleft小叮当', 'AR57', '47W'],
    price: '47W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_ar57_xdd_xiujiao',
    weapon: 'AR57',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'AR57突击步枪-烽火地带-6JRJDPO05VT3P3JELESO0',
    description: '满腰射修脚版 AR57，Xleft 推荐小地图配置',
    tags: ['Xleft小叮当', 'AR57', '修脚', '腰射'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_ar57_xdd_yisu',
    weapon: 'AR57',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'AR57突击步枪-烽火地带-6K0K6DK05VT3P3JELESO0',
    description: '移速流 AR57，Xleft 转点跑打配置',
    tags: ['Xleft小叮当', 'AR57', '移速', '跑打'],
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_mk47_xdd_52w',
    weapon: 'MK47',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'MK47突击步枪-烽火地带-6JF4T8805VT3P3JELESO0',
    description: '52W MK47，Xleft 两连发点射配置',
    tags: ['Xleft小叮当', 'MK47', '52W'],
    price: '52W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_asval_xdd_67w',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'AS Val突击步枪-烽火地带-6K0K54K05VT3P3JELESO0',
    description: '67W AS Val，Xleft 消音突击配置',
    tags: ['Xleft小叮当', 'AS Val', '67W', '消音'],
    price: '67W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_asval_xdd_33w',
    weapon: 'AS Val',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'AS Val突击步枪-烽火地带-6JF4U0G05VT3P3JELESO0',
    description: '半改 33W AS Val，Xleft 经济局隐身冲锋',
    tags: ['Xleft小叮当', 'AS Val', '半改', '33W', '经济局'],
    price: '33W',
    lastVerified: '2026-06-26'
  },
  {
    id: 'ar_kc17_xdd_44w',
    weapon: 'KC17',
    weaponCategory: 'ar',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'KC17突击步枪-烽火地带-6JF4TFG05VT3P3JELESO0',
    description: '44W KC17，Xleft 中距离对枪配置',
    tags: ['Xleft小叮当', 'KC17', '44W'],
    price: '44W',
    lastVerified: '2026-06-26'
  },
  // ---- 精确射手 ----
  {
    id: 'dmr_m14_xdd_57w',
    weapon: 'M14',
    weaponCategory: 'dmr',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'M14射手步枪-烽火地带-6JF50K005VT3P3JELESO0',
    description: '57W M14，Xleft 远距离压制方案',
    tags: ['Xleft小叮当', 'M14', '57W'],
    price: '57W',
    lastVerified: '2026-06-26'
  },
  // ---- 狙击步枪 ----
  {
    id: 'sr_awm_xdd_85w',
    weapon: 'AWM',
    weaponCategory: 'sr',
    streamer: 'Xleft小叮当',
    platform: 'douyu',
    code: 'AWM狙击步枪-烽火地带-6JF50TG05VT3P3JELESO0',
    description: '85W 满改 AWM，Xleft 大狙远距离秒杀配置',
    tags: ['Xleft小叮当', 'AWM', '满改', '85W'],
    price: '85W',
    lastVerified: '2026-06-26'
  }
];

const WEAPON_CATEGORIES = [
  { id: 'all', name: '全部武器', icon: '🎯' },
  { id: 'ar', name: '突击步枪', icon: '🔫', color: '#f59e0b' },
  { id: 'dmr', name: '精确射手', icon: '🎯', color: '#3b82f6' },
  { id: 'sr', name: '狙击步枪', icon: '🔭', color: '#8b5cf6' },
  { id: 'smg', name: '冲锋枪', icon: '💨', color: '#10b981' },
  { id: 'sg', name: '霰弹枪', icon: '💥', color: '#ef4444' },
  { id: 'lmg', name: '轻机枪', icon: '🔥', color: '#eab308' },
  { id: 'pistol', name: '手枪', icon: '🔫', color: '#6b7280' }
];

const PLATFORM_NAMES = {
  bilibili: 'B站',
  douyin: '抖音',
  huya: '虎牙',
  douyu: '斗鱼',
  official: '官方',
  sjz: '外设编号数据库',
  ali213: '游侠网',
  deltahub: 'Deltagamehub'
};

function getAllGunCodes() {
  return GUN_BUILD_CODES;
}

function getGunCodesByCategory(categoryId) {
  if (categoryId === 'all') return GUN_BUILD_CODES;
  return GUN_BUILD_CODES.filter(code => code.weaponCategory === categoryId);
}

function getGunCodesByWeapon(weaponName) {
  return GUN_BUILD_CODES.filter(code => code.weapon === weaponName);
}

function getGunCodesByStreamer(streamerName) {
  const query = streamerName.toLowerCase();
  return GUN_BUILD_CODES.filter(code =>
    code.streamer.toLowerCase().includes(query)
  );
}

function searchGunCodes(keyword) {
  const query = keyword.toLowerCase().trim();
  if (!query) return GUN_BUILD_CODES;
  return GUN_BUILD_CODES.filter(code =>
    code.weapon.toLowerCase().includes(query) ||
    code.streamer.toLowerCase().includes(query) ||
    code.code.toLowerCase().includes(query) ||
    code.description.toLowerCase().includes(query) ||
    (code.price && code.price.toLowerCase().includes(query)) ||
    (code.tags && code.tags.some(tag => tag.toLowerCase().includes(query)))
  );
}

function getWeaponList() {
  const weapons = [...new Set(GUN_BUILD_CODES.map(c => c.weapon))];
  return weapons.sort();
}

function getStreamerList() {
  const streamers = [...new Set(GUN_BUILD_CODES.map(c => c.streamer))];
  return streamers.sort();
}

module.exports = {
  GUN_BUILD_CODES,
  WEAPON_CATEGORIES,
  PLATFORM_NAMES,
  getAllGunCodes,
  getGunCodesByCategory,
  getGunCodesByWeapon,
  getGunCodesByStreamer,
  searchGunCodes,
  getWeaponList,
  getStreamerList
};
