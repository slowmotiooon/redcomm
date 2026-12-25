/**
 * 纯 TypeScript 流式 UTF-8 解码器
 * 用于微信小程序 `wx.request({ enableChunked: true })` 的 `onChunkReceived(ArrayBuffer)`，
 * 避免依赖基础库未必提供的全局 `TextDecoder`，并正确处理跨分片截断的中文多字节序列。
 */
export class StreamingUtf8Decoder {
  private pending: number[] = [];

  decode(chunk: ArrayBuffer | Uint8Array, flush = false): string {
    const incoming = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    const bytes =
      this.pending.length > 0
        ? new Uint8Array([...this.pending, ...Array.from(incoming)])
        : incoming;
    this.pending = [];

    let out = '';
    let i = 0;

    while (i < bytes.length) {
      const b0 = bytes[i];

      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
        i += 1;
        continue;
      }

      let seqLen = 0;
      let codePoint = 0;
      if ((b0 & 0xe0) === 0xc0) {
        seqLen = 2;
        codePoint = b0 & 0x1f;
      } else if ((b0 & 0xf0) === 0xe0) {
        seqLen = 3;
        codePoint = b0 & 0x0f;
      } else if ((b0 & 0xf8) === 0xf0) {
        seqLen = 4;
        codePoint = b0 & 0x07;
      } else {
        // Invalid leading byte
        out += '\ufffd';
        i += 1;
        continue;
      }

      if (i + seqLen > bytes.length) {
        if (flush) {
          out += '\ufffd';
          break;
        }
        for (let k = i; k < bytes.length; k += 1) {
          this.pending.push(bytes[k]);
        }
        break;
      }

      let valid = true;
      for (let j = 1; j < seqLen; j += 1) {
        const bj = bytes[i + j];
        if ((bj & 0xc0) !== 0x80) {
          valid = false;
          break;
        }
        codePoint = (codePoint << 6) | (bj & 0x3f);
      }

      if (!valid) {
        out += '\ufffd';
        i += 1;
        continue;
      }

      if (codePoint <= 0xffff) {
        out += String.fromCharCode(codePoint);
      } else {
        const cp = codePoint - 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      }
      i += seqLen;
    }

    return out;
  }

  flush(): string {
    return this.decode(new Uint8Array(0), true);
  }
}
