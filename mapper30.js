import Mapper0 from "./mapper0.js";

// UNROM 512 (Mapper 30): 32 KB switchable PRG bank (bits 0-4),
// 8 KB CHR-RAM bank (bits 5-6, 32 KB total), 1-screen mirroring select (bit 7).
// See https://www.nesdev.org/wiki/UNROM_512
// Added by 少年歌行 for WhaleNES (JSNES upstream lacks mapper 30).
class Mapper30 extends Mapper0 {
  static mapperName = "UNROM512";

  constructor(nes) {
    super(nes);
    this.chrBanks = [new Uint8Array(0x2000), new Uint8Array(0x2000),
                     new Uint8Array(0x2000), new Uint8Array(0x2000)];
    this.chrBank = 0;
  }

  write(address, value) {
    if (address < 0x8000) {
      super.write(address, value);
      return;
    }
    this.loadRomBank(value & 0x1f, 0x8000);
    const chr = (value >> 5) & 0x3;
    if (chr !== this.chrBank) {
      const ppu = this.nes.ppu;
      this.chrBanks[this.chrBank].set(ppu.vramMem.subarray(0, 0x2000));
      this.chrBank = chr;
      ppu.vramMem.set(this.chrBanks[chr], 0);
      for (let t = 0; t < 512; t++) {
        ppu.ptTile[t].setBuffer(ppu.vramMem.subarray(t * 16, t * 16 + 16));
      }
    }
    // Mirroring: only switch when the ROM declares 1-screen via submapper;
    // otherwise keep the header mirroring (fixed H/V boards).
    if (this.nes.rom.submapper === 0 && this.oneScreen) {
      this.nes.ppu.setMirroring(value & 0x80
        ? this.nes.rom.SINGLESCREEN_MIRRORING2
        : this.nes.rom.SINGLESCREEN_MIRRORING);
    }
  }

  loadROM() {
    if (!this.nes.rom.valid) {
      throw new Error("UNROM512: Invalid ROM! Unable to load.");
    }
    this.loadRomBank(0, 0x8000);
    this.loadRomBank(this.nes.rom.romCount - 1, 0xc000);
    this.nes.cpu.requestIrq(this.nes.cpu.IRQ_RESET);
  }
}

export default Mapper30;
