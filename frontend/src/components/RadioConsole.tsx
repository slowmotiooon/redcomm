import { BookOpen, RotateCcw, Send, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { encodeChineseToTelegraph, PRESET_CHINESE_PHRASES } from '../data/codebook';
import type { Difficulty, MissionConfig, SpeedPreset, ThreatState } from '../types';
import { MissionHUD } from './MissionHUD';
import { Oscilloscope } from './Oscilloscope';
import { PaperTape } from './PaperTape';
import { TelegraphKey } from './TelegraphKey';

export interface RadioConsoleProps {
  received: string[];
  onReview: () => void;
  mission: MissionConfig | null;
  difficulty: Difficulty;
  poweredOn: boolean;
  threatState: ThreatState | null;
  targetText: string;
  decodedText: string;
  liveBuffer: string;
  statusBanner: string | null;
  speedPreset: SpeedPreset;
  onChangeSpeed: (preset: SpeedPreset) => void;
  pitchHz: number;
  onChangePitch: (val: number) => void;
  volume: number;
  onChangeVolume: (val: number) => void;
  noiseLevel: number;
  onChangeNoise: (val: number) => void;
  isKeyDown: boolean;
  keyDisabled: boolean;
  keyDisabledReason?: string;
  onKeyDown: () => void;
  onKeyUp: () => void;
  onBackspace: () => void;
  onClear: () => void;
  // Receive-only
  rxInput: string;
  onChangeRxInput: (val: string) => void;
  onPlayIncoming: () => void;
  onStopIncoming: () => void;
  isPlayingIncoming: boolean;
  rxPulseActive: boolean;
  rxPulseSymbol?: '.' | '-' | 'gap';
  replayCount: number;
  hasPlayed: boolean;
  // Mission 2 & 3
  onHandCrank: () => void;
  crankSpinKey: number;
  onChangeTuning: (freqMhz: number, bandwidthHz: number) => void;
  // Free practice
  freePracticeText: string;
  onChangeFreePracticeText: (text: string) => void;
  onPreviewFreeMorse: (text: string) => void;
  // HUD actions
  onSubmit: () => void;
  onRestart: () => void;
  onOpenMissionHistory: () => void;
  onRequestFreeCoach: () => void;
  submitting: boolean;
}

export function RadioConsole(props: RadioConsoleProps) {
  const { mission, threatState, difficulty } = props;
  const [freeTab, setFreeTab] = useState<'ascii' | 'chinese'>('ascii');
  const [chineseInput, setChineseInput] = useState('红军胜利');

  const encodedChinese = useMemo(
    () => encodeChineseToTelegraph(chineseInput.trim()),
    [chineseInput],
  );
  const encodedDigitsTarget = useMemo(
    () =>
      encodedChinese.some((item) => !item.code)
        ? ''
        : encodedChinese.map((item) => item.code).join(' '),
    [encodedChinese],
  );

  const snr = threatState?.snr ?? 0.92;

  const oscilloscopeMode: 'TX' | 'RX' | 'IDLE' = props.isKeyDown
    ? 'TX'
    : props.isPlayingIncoming
      ? 'RX'
      : 'IDLE';

  const finished = threatState?.status === 'victory' || threatState?.status === 'failed';
  const complete = props.decodedText.trim().length >= props.targetText.trim().length;
  const locked =
    props.submitting ||
    props.isKeyDown ||
    !!props.liveBuffer ||
    !props.decodedText.trim() ||
    !props.targetText.trim() ||
    (!!mission && !complete);
  const toggleAudio = () => props.onChangeVolume(props.volume ? 0 : 0.72);
  return (
    <div className="station">
      <aside className="dossier">
        <div className={mission ? 'print scene-' + mission.order : 'practice-print'}>
          {mission && (
            <span>
              第 {mission.order} 关　{mission.date}
            </span>
          )}
        </div>
        <div className="notes">
          <div className="kicker">{mission?.location ?? '短波电台'}</div>
          <h1>{mission?.title ?? '报务练习室'}</h1>
          <p>
            {mission
              ? {
                  receive_only:
                    difficulty === 'immersive'
                      ? '播放来报，把每组点划和下方键盘对照，依次填入 6 个字符。可反复收听。'
                      : '听音抄收 6 个字符。可重听，请先打开声音。',
                  transmit_power: '按目标点划依次发报。电量不足时，点击手摇发电或按 R 键补电。',
                  transmit_jamming: '拖动频率和带宽滑块，避开干扰，锁定信道后再拍发呼号。',
                  transmit_stealth: '分段拍发电文。暴露度接近上限时松开电键，等测向车离开。',
                }[mission.mode]
              : '设置练习词，试听后跟着点划拍发。完成后可以请教官点评。'}
          </p>
          {mission && (
            <details>
              <summary>任务背景</summary>
              <p>{mission.briefing}</p>
            </details>
          )}
          <button className="link-btn" onClick={props.onOpenMissionHistory}>
            <BookOpen size={16} />
            {mission ? '本关史料' : '史料问答'}
          </button>
        </div>
        <div className="knobs">
          <h3>
            <SlidersHorizontal size={16} />
            电台设置
          </h3>
          <label>
            主音量 <b>{Math.round(props.volume * 100)}%</b>
            <input
              type="range"
              aria-label="主音量"
              min={0}
              max={1}
              step={0.02}
              value={props.volume}
              onChange={(e) => props.onChangeVolume(+e.target.value)}
            />
          </label>
          <label>
            音调 <b>{props.pitchHz} Hz</b>
            <input
              type="range"
              aria-label="音调"
              min={500}
              max={900}
              step={10}
              value={props.pitchHz}
              onChange={(e) => props.onChangePitch(+e.target.value)}
            />
          </label>
          <label>
            底噪 <b>{Math.round(props.noiseLevel * 100)}%</b>
            <input
              type="range"
              aria-label="底噪"
              min={0}
              max={0.6}
              step={0.02}
              value={props.noiseLevel}
              onChange={(e) => props.onChangeNoise(+e.target.value)}
            />
          </label>
        </div>
      </aside>
      <section className="workbench">
        <MissionHUD {...props} />
        <div className="scope-wrap">
          <button
            aria-label={props.volume ? '静音' : '打开声音'}
            title={props.volume ? '静音' : '打开声音'}
            className="speaker"
            onClick={toggleAudio}
          >
            {props.volume ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <Oscilloscope
            freqHz={props.pitchHz}
            snr={snr}
            mode={oscilloscopeMode}
            poweredOn={props.poweredOn}
            mission={mission}
            difficulty={difficulty}
            threatState={threatState}
          />
        </div>
        {!props.volume && (difficulty === 'pro' || !mission) && (
          <button className="link-btn" onClick={toggleAudio}>
            当前已静音，点击打开声音
          </button>
        )}
        <fieldset disabled={finished} className="input-zone">
          <PaperTape
            received={props.received}
            targetText={props.targetText}
            decodedText={props.decodedText}
            liveBuffer={props.liveBuffer}
            difficulty={difficulty}
            receiveOnly={mission?.mode === 'receive_only'}
            onBackspace={props.onBackspace}
            onClear={props.onClear}
            statusBanner={props.statusBanner}
          />

          {!mission && (
            <div className="practice">
              <div className="speed">
                <button aria-pressed={freeTab === 'ascii'} onClick={() => setFreeTab('ascii')}>
                  英文呼号
                </button>
                <button aria-pressed={freeTab === 'chinese'} onClick={() => setFreeTab('chinese')}>
                  中文电报明码
                </button>
              </div>
              {freeTab === 'ascii' ? (
                <input
                  aria-label="练习目标"
                  value={props.freePracticeText}
                  placeholder="输入英文或数字"
                  onChange={(e) =>
                    props.onChangeFreePracticeText(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9 ]/g, '')
                        .slice(0, 24),
                    )
                  }
                />
              ) : (
                <>
                  <input
                    aria-label="中文电报"
                    value={chineseInput}
                    onChange={(e) => setChineseInput(e.target.value.slice(0, 12))}
                  />
                  <div className="tools">
                    {PRESET_CHINESE_PHRASES.map((word) => (
                      <button key={word} onClick={() => setChineseInput(word)}>
                        {word}
                      </button>
                    ))}
                  </div>
                  <p>{encodedChinese.map((x) => x.char + ' ' + (x.code ?? '未录')).join('　')}</p>
                  <button
                    className="solid"
                    disabled={!encodedDigitsTarget}
                    onClick={() => props.onChangeFreePracticeText(encodedDigitsTarget)}
                  >
                    设为发报目标
                  </button>
                </>
              )}
              <button
                className="link-btn"
                disabled={
                  !props.isPlayingIncoming &&
                  !(freeTab === 'ascii' ? props.freePracticeText.trim() : encodedDigitsTarget)
                }
                onClick={
                  props.isPlayingIncoming
                    ? props.onStopIncoming
                    : () =>
                        props.onPreviewFreeMorse(
                          freeTab === 'ascii' ? props.freePracticeText : encodedDigitsTarget,
                        )
                }
              >
                {props.isPlayingIncoming ? '停止播放' : '试听电码'}
              </button>
            </div>
          )}
          {!finished && (
            <TelegraphKey
              editing={!!props.liveBuffer}
              maxLength={props.targetText.length}
              onSubmit={props.onSubmit}
              receiveOnly={mission?.mode === 'receive_only'}
              difficulty={difficulty}
              speedPreset={props.speedPreset}
              onChangeSpeed={props.onChangeSpeed}
              isKeyDown={props.isKeyDown}
              disabled={props.keyDisabled}
              disabledReason={props.keyDisabledReason}
              onKeyDown={props.onKeyDown}
              onKeyUp={props.onKeyUp}
              rxInput={props.rxInput}
              onChangeRxInput={props.onChangeRxInput}
              onPlayIncoming={props.onPlayIncoming}
              onStopIncoming={props.onStopIncoming}
              isPlayingIncoming={props.isPlayingIncoming}
              rxPulseActive={props.rxPulseActive}
              rxPulseSymbol={props.rxPulseSymbol}
              replayCount={props.replayCount}
              hasPlayed={props.hasPlayed}
            />
          )}
        </fieldset>
        <div className="station-row controls">
          <button className="link-btn" onClick={props.onRestart}>
            <RotateCcw size={15} />
            重新开始
          </button>
          <span>
            {finished
              ? threatState.status === 'victory'
                ? '已通关'
                : '未通关'
              : mission
                ? (difficulty === 'pro' ? '85%' : '70%') + ' 准确率通关'
                : ''}
          </span>
          {finished ? (
            <button className="solid" onClick={props.onReview}>
              查看战报
            </button>
          ) : (
            <button
              className="solid"
              disabled={locked}
              onClick={mission ? props.onSubmit : props.onRequestFreeCoach}
            >
              <Send size={15} />
              {mission ? '提交战报' : '教官点评'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
