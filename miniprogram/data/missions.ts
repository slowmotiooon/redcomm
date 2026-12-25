// Auto-generated from backend/knowledge_base/missions.json via `pnpm run sync-kb`
import type { MissionConfig } from '../types/index';

export const FALLBACK_MISSIONS: MissionConfig[] = [
  {
    "id": "mission_01_longgang",
    "order": 1,
    "title": "半部电台起家",
    "subtitle": "只收不发 · 龙冈侦听",
    "date": "1930年12月",
    "location": "江西 · 龙冈",
    "mode": "receive_only",
    "briefing": "第一次反“围剿”龙冈战斗刚刚结束，红军从国民党第18师缴获了一部15瓦无线电台。发报部分在战斗中损毁，仅剩收信机能够工作。此刻你就是红军第一批无线电侦听员——紧盯耳机，在静电噪声与信号衰落中完整抄录敌军电文代号，切记：这半部电台只能接收，不能发射。",
    "historicalContext": "1930年12月30日，红一方面军在江西永丰龙冈地区全歼国民党第18师并活捉前线总指挥张辉瓒，缴获了一部15瓦电台（因发报部分受损，仅能收报，史称“半部电台”）。1931年1月，红军在江西宁都小布正式成立第一支无线电队，由王诤任队长、冯文彬任政治委员。毛泽东后来回忆红军通信事业时，常称我党我军无线电工作是“半部电台起家”。",
    "targetMessage": "LONG18",
    "displayHint": "敌第18师进抵龙冈，请听音抄录敌军电文代号",
    "radioParams": {
      "baseFreqHz": 660,
      "unitMs": 110,
      "noiseLevel": 0.18,
      "qsbDepth": 0.15
    },
    "mechanics": {
      "timeLimitSec": 120
    },
    "relatedDocIds": [
      "doc_half_radio_01",
      "doc_wangzheng_02",
      "doc_red_radio_school_03"
    ]
  },
  {
    "id": "mission_02_longmarch",
    "order": 2,
    "title": "手摇发电的千里眼",
    "subtitle": "能源受限 · 长征行军电台",
    "date": "1935年春",
    "location": "黔北 · 长征途中",
    "mode": "transmit_power",
    "briefing": "部队正昼夜兼程转战黔北，山谷间没有市电供应，行军电台全靠通信战士轮流手摇发电机维持供电。一旦停止摇动，蓄电迅速衰减，电报发到一半就会断电中断。请及时手摇蓄电，稳住点划节奏，向各军团发出遵义方向密令。",
    "historicalContext": "长征途中，中央红军无线电分队和军委二局背负沉重的收发报机与手摇发电机翻山越岭。由于没有稳定电源，报务员与摇机员常常在行军间隙、潮湿山洞或深夜宿营地轮番手摇发电，手掌磨出血泡仍坚持通联。准确及时的无线电侦察与指挥，使中央红军得以在四渡赤水等战役中掌握敌军动向，实现机动灵活作战。",
    "targetMessage": "ZUNYI",
    "displayHint": "长征途中无市电供应，请摇动发电机蓄电并向各军团发出遵义方向密令",
    "radioParams": {
      "baseFreqHz": 680,
      "unitMs": 105,
      "noiseLevel": 0.22,
      "qsbDepth": 0.22
    },
    "mechanics": {
      "timeLimitSec": 110,
      "batteryDrainPerSec": 13,
      "batteryIdleDrainPerSec": 1.5,
      "crankChargePerTap": 9
    },
    "relatedDocIds": [
      "doc_longmarch_crank_01",
      "doc_second_bureau_02",
      "doc_chishui_intel_03"
    ]
  },
  {
    "id": "mission_03_yanan",
    "order": 3,
    "title": "突破封锁的新华电波",
    "subtitle": "调谐抗干扰 · 延安呼号",
    "date": "1940年12月",
    "location": "陕北 · 延安",
    "mode": "transmit_jamming",
    "briefing": "延安王皮湾窑洞里的发射机即将启动，但附近频段出现强力干扰信号。若在受干扰频率强行拍发，呼号会被噪声吞没。请先旋转调谐旋钮搜寻清晰频点，确保信噪比越过门限后，再准确拍发延安新华广播电台的呼号 XNCR。",
    "historicalContext": "1940年12月30日，中国共产党创办的第一座广播电台——延安新华广播电台（呼号 XNCR）在延安王皮湾正式播音。当时物资极度匮乏，发射机由技术人员在窑洞中利用缴获零件与有限器材拼装改造而成，却成功冲破国民党新闻封锁与无线电干扰，把党中央的声音传向全国和敌后各抗日根据地。",
    "targetMessage": "XNCR",
    "displayHint": "延安新华广播电台呼号 XNCR，请旋转调谐旋钮避开敌台干扰并准确拍发",
    "radioParams": {
      "baseFreqHz": 700,
      "unitMs": 100,
      "noiseLevel": 0.28,
      "qsbDepth": 0.25
    },
    "mechanics": {
      "timeLimitSec": 110,
      "jammingFreqMhz": 7.12,
      "clearFreqMhz": 7.24,
      "freqMinMhz": 7,
      "freqMaxMhz": 7.3,
      "snrThreshold": 0.68
    },
    "relatedDocIds": [
      "doc_yanan_xncr_01",
      "doc_yanan_diy_02",
      "doc_yanan_network_03"
    ]
  },
  {
    "id": "mission_04_shanghai",
    "order": 4,
    "title": "永不消逝的电波",
    "subtitle": "隐蔽战线 · 躲避测向车",
    "date": "1948年冬",
    "location": "上海 · 隐蔽战线阁楼",
    "mode": "transmit_stealth",
    "briefing": "夜深人静，弄堂外隐约传来巡逻车引擎声，国民党测向车正沿着电波方向收紧包围圈。连续按压电键发报会迅速抬升暴露度，一旦暴露值满格，测向车就会锁定阁楼位置。请采取“短促发报、及时停顿冷却”的隐蔽纪律，在限定时间内发出最后情报。",
    "historicalContext": "解放战争后期，中共上海地下电台在国民党当局高压搜捕、无线电测向车巡逻与分区停电排查的险恶环境中坚持工作。李白烈士于1948年12月30日凌晨发报时被捕，1949年5月7日在上海浦东戚家庙英勇就义。以李白、秦鸿钧、张困斋等为代表的隐蔽战线报务员，用生命守护了党中央与上海地下党之间的红色电波。",
    "targetMessage": "VICTORY",
    "displayHint": "对应密电译意：黎明将至，坚持胜利 — 在测向车锁定前发出最后情报",
    "radioParams": {
      "baseFreqHz": 680,
      "unitMs": 100,
      "noiseLevel": 0.24,
      "qsbDepth": 0.2
    },
    "mechanics": {
      "timeLimitSec": 95,
      "exposureRisePerSec": 11.5,
      "exposureCoolPerSec": 6.5
    },
    "relatedDocIds": [
      "doc_libai_01",
      "doc_shanghai_df_02",
      "doc_qinhongjun_03"
    ]
  }
];
