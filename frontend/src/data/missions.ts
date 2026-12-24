import type { MissionConfig } from '../types';

export const FALLBACK_MISSIONS: MissionConfig[] = [
  {
    id: 'mission_01_longgang',
    order: 1,
    title: '半部电台',
    subtitle: '第一次反“围剿”龙冈破译',
    date: '1930年12月',
    location: '江西·龙冈',
    mode: 'receive_only',
    briefing:
      '我军在龙冈战斗中缴获敌十八师一部电台，但发射部分已遭破坏，仅存接收机可用。请立即戴上耳机，在短波杂音与信号衰落（QSB）中完整抄收敌台明码呼号与番号电文。',
    historicalContext:
      '1930年12月30日，红军在龙冈战斗中全歼国民党军第十八师，缴获一部仅有接收功能的“半部电台”。这标志着人民军队无线电侦察与通信事业的开端。此后“半部电台”伴随红军历经多次反“围剿”，在战场上屡建奇功。',
    targetMessage: 'LONG18',
    displayHint: '敌十八师龙冈方向明码呼号：LONG18（支持重听，注意长短音节奏与数字 1/8 的区分）',
    radioParams: {
      baseFreqHz: 680,
      unitMs: 115,
      noiseLevel: 0.14,
      qsbDepth: 0.25,
    },
    mechanics: {
      timeLimitSec: 120,
    },
    relatedDocIds: [
      'doc_half_radio_01',
      'doc_wangzheng_02',
      'doc_red_radio_school_03',
    ],
  },
  {
    id: 'mission_02_longmarch',
    order: 2,
    title: '飞越天险',
    subtitle: '长征途中手摇发电发报',
    date: '1935年春',
    location: '黔北·长征途中',
    mode: 'transmit_power',
    briefing:
      '红军主力转战黔北，急需将遵义方向集结密电火速发往军委纵队。严寒行军导致蓄电池电压骤降，发报时电量持续消耗。请交替使用手摇发电机补充电力，保持电键节奏稳定，将全部报文发出！',
    historicalContext:
      '长征途中，红军通信兵不仅要克服崇山峻岭与敌军围追堵截，还经常面临油料短缺、电池老化等问题。战士们靠人力扛运笨重的电台和手摇发电机，在雨雪交加的黑夜中一摇一拍，保证党中央的指挥声音从未中断。',
    targetMessage: 'ZUNYI',
    displayHint: '军委急电简码：ZUNYI（电量低于 30% 时音调将出现压降变低，点击摇柄或按 R 键手摇充电）',
    radioParams: {
      baseFreqHz: 660,
      unitMs: 105,
      noiseLevel: 0.18,
      qsbDepth: 0.28,
    },
    mechanics: {
      timeLimitSec: 110,
      batteryDrainPerSec: 16,
      batteryIdleDrainPerSec: 2.2,
      crankChargePerTap: 18,
    },
    relatedDocIds: [
      'doc_longmarch_crank_01',
      'doc_second_bureau_02',
      'doc_chishui_intel_03',
    ],
  },
  {
    id: 'mission_03_yanan',
    order: 3,
    title: '窑洞听风',
    subtitle: '突破敌台干扰播发新华呼号',
    date: '1940年12月',
    location: '陕北·延安',
    mode: 'transmit_jamming',
    briefing:
      '延安新华广播电台试播在即，敌台正在 7.12 MHz 附近释放强阻塞式噪声干扰。请旋转调谐旋钮搜寻 7.0–7.3 MHz 频段内的清晰窗口，并收窄中频滤波器带宽，待信噪比锁定后立即发报！',
    historicalContext:
      '1940年12月30日，延安新华广播电台（呼号 XNCR）在陕北窑洞中正式开始播音，它是中国人民广播事业的起点。在极为简陋的设备和敌台疯狂干扰下，通信技术人员自制零件、灵活变通频率，把延安的声音传向全国和世界。',
    targetMessage: 'XNCR',
    displayHint: '延安新华广播电台呼号：XNCR（避开 7.12 MHz 干扰中心，调至 7.24 MHz 附近并收窄滤波器带宽锁定信号）',
    radioParams: {
      baseFreqHz: 700,
      unitMs: 100,
      noiseLevel: 0.22,
      qsbDepth: 0.35,
    },
    mechanics: {
      timeLimitSec: 115,
      jammingFreqMhz: 7.12,
      clearFreqMhz: 7.24,
      freqMinMhz: 7.0,
      freqMaxMhz: 7.3,
      snrThreshold: 0.68,
    },
    relatedDocIds: [
      'doc_yanan_xncr_01',
      'doc_yanan_diy_02',
      'doc_yanan_network_03',
    ],
  },
  {
    id: 'mission_04_shanghai',
    order: 4,
    title: '永不消逝的电波',
    subtitle: '黎明前隐蔽战线限时报捷',
    date: '1948年冬',
    location: '上海·隐蔽战线阁楼',
    mode: 'transmit_stealth',
    briefing:
      '黎明前的上海笼罩在白色恐怖之中，敌军分区停电并出动测向车沿街搜索地下电台。你的每一次发报都会提高暴露度，停键静默则可缓慢降温。请在暴露度抵达 100% 且倒计时归零前，精准送出最后的情报！',
    historicalContext:
      '以李白等烈士为代表的地下战线报务员，长期潜伏于敌人心脏地带，在狭小阁楼里用极其简陋的发射机与党中央保持秘密联络。面对测向车的严密搜捕，他们以过硬的发报技术与大无畏的牺牲精神，诠释了“同志们，永别了，我想念你们”的信仰力量。',
    targetMessage: 'VICTORY',
    displayHint: '黎明决战密电：VICTORY（发报时暴露度以 11.5%/秒 上升，静默以 6.5%/秒 冷却，切忌拖泥带水）',
    radioParams: {
      baseFreqHz: 720,
      unitMs: 95,
      noiseLevel: 0.2,
      qsbDepth: 0.3,
    },
    mechanics: {
      timeLimitSec: 95,
      exposureRisePerSec: 11.5,
      exposureCoolPerSec: 6.5,
    },
    relatedDocIds: [
      'doc_libai_01',
      'doc_shanghai_df_02',
      'doc_qinhongjun_03',
    ],
  },
];
