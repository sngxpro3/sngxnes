import Mapper0 from "./mapper0.js";
import Mapper4 from "./mapper4.js";

// Extra mappers added by 少年歌行 for WhaleNES.
// Specs per NESdev wiki. Expansion audio (VRC6/VRC7/N163/FME-7) not emulated;
// games still run without the extra channels.

class Base extends Mapper0 {
  prg16(bank, addr = 0x8000) { this.loadRomBank(bank, addr); }
  prg32(bank) { this.load32kRomBank(bank, 0x8000); }
  prg8(bank, addr) { this.load8kRomBank(bank, addr); }
  chr8(bank) { this.loadVromBank(bank * 2, 0); this.loadVromBank(bank * 2 + 1, 0x1000); }
  chr4(bank, addr) { this.loadVromBank(bank, addr); }
  chr2(bank, addr) { this.load2kVromBank(bank, addr); }
  chr1(bank, addr) { this.load1kVromBank(bank, addr); }
  mirror(m) { this.nes.ppu.setMirroring(m); }
  get V() { return this.nes.rom.VERTICAL_MIRRORING; }
  get H() { return this.nes.rom.HORIZONTAL_MIRRORING; }
  get S0() { return this.nes.rom.SINGLESCREEN_MIRRORING; }
  get S1() { return this.nes.rom.SINGLESCREEN_MIRRORING2; }
  initPrg16FixedLast() {
    this.prg16(0, 0x8000);
    this.prg16(this.nes.rom.romCount - 1, 0xc000);
  }
  initPrg32() { this.prg32(0); }
  initPrg8FixedLast() {
    const n = this.nes.rom.romCount * 2;
    this.prg8(0, 0x8000); this.prg8(1, 0xa000);
    this.prg8(n - 2, 0xc000); this.prg8(n - 1, 0xe000);
  }
  loadROM() {
    if (!this.nes.rom.valid) throw new Error("Invalid ROM!");
    this.init();
    this.loadCHRROM();
    this.nes.cpu.requestIrq(this.nes.cpu.IRQ_RESET);
  }
  init() { this.initPrg16FixedLast(); }
  write(address, value) {
    if (address < 0x8000) { this.writeLow(address, value); return; }
    this.reg(address, value);
  }
  writeLow(address, value) { super.write(address, value); }
  reg() {}
}

// Scanline IRQ helper mixin via subclass fields
class IrqBase extends Base {
  constructor(nes) { super(nes); this.irqCounter = 0; this.irqLatch = 0; this.irqEnabled = false; }
  clockIrqCounter() {
    if (this.irqCounter === 0) this.irqCounter = this.irqLatch;
    else this.irqCounter--;
    if (this.irqCounter === 0 && this.irqEnabled) {
      this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL);
    }
  }
}

// --- MMC4 (10), like MMC2 (9) with 16KB PRG ---
class Mapper10 extends Base {
  constructor(nes) { super(nes); this.latch = [0xfd, 0xfe]; this.chr = [[0, 0], [0, 0]]; }
  init() { this.initPrg16FixedLast(); }
  reg(a, v) {
    if (a >= 0xa000 && a < 0xb000) this.prg16(v & 0xf, 0x8000);
    else if (a >= 0xb000 && a < 0xc000) { this.chr[0][0] = v & 0x1f; this.applyChr(); }
    else if (a >= 0xc000 && a < 0xd000) { this.chr[0][1] = v & 0x1f; this.applyChr(); }
    else if (a >= 0xd000 && a < 0xe000) { this.chr[1][0] = v & 0x1f; this.applyChr(); }
    else if (a >= 0xe000 && a < 0xf000) { this.chr[1][1] = v & 0x1f; this.applyChr(); }
    else if (a >= 0xf000) this.mirror(v & 1 ? this.H : this.V);
  }
  applyChr() {
    this.chr4(this.chr[0][this.latch[0] === 0xfd ? 0 : 1], 0);
    this.chr4(this.chr[1][this.latch[1] === 0xfd ? 0 : 1], 0x1000);
  }
}

// --- CPROM (13): PRG32 + CHR 4K switch at $1000 ---
class Mapper13 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) { if (a >= 0x8000) this.chr4(v & 3, 0x1000); }
}

// --- Mapper 15 (100-in-1): PRG8/16/32 modes ---
class Mapper15 extends Base {
  reg(a, v) {
    const bank = v & 0x3f, mode = (a >> 0) & 3;
    if (mode === 0) { this.prg16(bank, 0x8000); this.prg16(bank, 0xc000); }
    else if (mode === 1) { this.prg16(bank & 0x3e, 0x8000); this.prg16((bank & 0x3e) | 1, 0xc000); }
    else if (mode === 2) { this.prg8(bank * 2, 0x8000); this.prg8(bank * 2 + 1, 0xa000); this.prg8(bank * 2, 0xc000); this.prg8(bank * 2 + 1, 0xe000); }
    else { this.prg16(bank, 0x8000); this.prg16(bank | 1, 0xc000); }
    this.mirror(v & 0x40 ? this.H : this.V);
  }
}

// --- Jaleco SS88006 (18) ---
class Mapper18 extends IrqBase {
  constructor(nes) { super(nes); this.prg = [0, 0, 0]; this.chr = new Array(8).fill(0); this.irqVal = 0; this.irqMask = 0; }
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    const r = (a >> 12) & 0xf, low = a & 1;
    if (r < 3) { this.prg[r] = low ? (this.prg[r] & 0xf) | (v << 4) : (this.prg[r] & 0xf0) | (v & 0xf); this.prg8(this.prg[r], 0x8000 + r * 0x2000); }
    else if (r < 0xb) { const i = r - 3; this.chr[i] = low ? (this.chr[i] & 0xf) | (v << 4) : (this.chr[i] & 0xf0) | (v & 0xf); this.chr1(this.chr[i], i * 0x400); }
    else if (r === 0xb) { this.irqVal = low ? (this.irqVal & 0xff) | ((v & 0xf) << 8) : (this.irqVal & 0xf00) | (v & 0xff); }
    else if (r === 0xc) { this.irqMask = v & 0xf; this.irqCounter = this.irqVal; }
    else if (r === 0xd) { this.irqEnabled = !!(v & 1); }
    else if (r === 0xe) { this.mirror([this.H, this.V, this.S0, this.S1][v & 3]); }
  }
  clockIrqCounter() {
    if (!this.irqEnabled) return;
    this.irqCounter = (this.irqCounter - 1) & 0xfff;
    if (this.irqCounter === 0xfff) this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL);
  }
}

// --- Namco 163 (19), no expansion audio ---
class Mapper19 extends IrqBase {
  constructor(nes) { super(nes); this.irqCount16 = 0; }
  init() { this.initPrg8FixedLast(); }
  writeLow(a, v) {
    if (a >= 0x4800 && a < 0x5000) { /* audio */ }
    else if (a >= 0x5000 && a < 0x5800) { this.irqCount16 = (this.irqCount16 & 0xff00) | v; }
    else if (a >= 0x5800 && a < 0x6000) { this.irqCount16 = (this.irqCount16 & 0xff) | ((v & 0x7f) << 8); this.irqEnabled = !!(v & 0x80); }
    else super.write(a, v);
  }
  reg(a, v) {
    if (a >= 0x8000 && a < 0xe000) {
      const i = (a >> 11) & 0x7;
      if (v < 0xe0) this.chr1(v, i * 0x400);
      else this.mirror(i < 4 ? (v & 1 ? this.S1 : this.S0) : this.H);
    } else if (a >= 0xe000) {
      const i = (a >> 11) & 0x3;
      if (i < 3) this.prg8(v & 0x3f, 0x8000 + i * 0x2000);
    }
  }
  clockIrqCounter() {
    if (!this.irqEnabled) return;
    this.irqCount16 = (this.irqCount16 + 113) & 0x7fff;
    if (this.irqCount16 >= 0x7fff - 113) this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL);
  }
}

// --- Konami VRC2/VRC4 (21,22,23,25) ---
function makeVrc24(a0bit, prgSwap, chrDiv = 1, a1bit = null, chrSwap = false) {
  if (a1bit === null) a1bit = a0bit + 1;
  return class extends IrqBase {
    cpuClockedIrq = true;
    constructor(nes) { super(nes); this.chr = new Array(8).fill(0); this.irqVal = 0; }
    init() { this.prg8(0, 0x8000); this.prg8(1, 0xa000); const n = this.nes.rom.romCount * 2; this.prg8(n - 2, 0xc000); this.prg8(n - 1, 0xe000); }
    reg(a, v) {
      const hi = a & 0xf000;
      if (hi === 0x8000) this.prg8(v & 0x1f, prgSwap ? 0xc000 : 0x8000);
      else if (hi === 0xa000) this.prg8(v & 0x1f, prgSwap ? 0x8000 : 0xa000);
      else if (hi >= 0xb000 && hi <= 0xe000) {
        const i = ((hi - 0xb000) >> 12) * 2 + ((a >> a1bit) & 1);
        this.chr[i] = ((a & (1 << a0bit)) !== 0) !== chrSwap ? (this.chr[i] & 0xf) | (v << 4) : (this.chr[i] & 0xf0) | (v & 0xf);
        this.chr1(Math.floor(this.chr[i] / chrDiv), i * 0x400);
      } else if (hi === 0x9000) {
        const sub = ((a >> a0bit) & 1) | (((a >> a1bit) & 1) << 1);
        if (sub === 0) this.mirror(v & 1 ? this.H : this.V);
        else if (sub === 2) { this.irqLatch = (this.irqLatch & 0xf0) | (v & 0xf); }
        else if (sub === 3) { this.irqLatch = (this.irqLatch & 0xf) | (v << 4); }
      } else if (hi === 0xf000) {
        const sub = ((a >> a0bit) & 1) | (((a >> a1bit) & 1) << 1);
        if (sub === 0) { this.irqEnableAfterAck = v & 1; this.irqEnabled = !!(v & 2); if (v & 2) this.irqCounter = this.irqLatch; }
        else if (sub === 1) { this.irqEnabled = !!this.irqEnableAfterAck; }
      }
    }
    clockIrqCounter() {
      if (!this.irqEnabled) return;
      if (this.irqCounter === 0xff) { this.irqCounter = this.irqLatch; this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL); }
      else this.irqCounter++;
    }
  };
}

// --- Konami VRC6 (24,26), no expansion audio ---
function makeVrc6(shift) {
  return class extends IrqBase {
    constructor(nes) { super(nes); this.chr = new Array(8).fill(0); }
    init() { this.prg16(0, 0x8000); this.prg16(this.nes.rom.romCount - 1, 0xc000); }
    reg(a, v) {
      const r = (a & 0xf000) | ((a >> shift) & 3);
      if (r === 0x8000) this.prg16(v & 0xf, 0x8000);
      else if (r === 0xc000) this.prg8(v & 0x1f, 0xc000);
      else if (r >= 0xd000 && r <= 0xe003) {
        const i = ((r - 0xd000) >> 12) * 4 + (r & 3);
        if (i < 8) { this.chr[i] = v; this.chr1(v, i * 0x400); }
      } else if (r === 0xb000) this.mirror([this.V, this.H, this.S0, this.S1][v & 3]);
      else if (r === 0xf000) this.irqLatch = v;
      else if (r === 0xf001) { this.irqEnabled = !!(v & 2); if (v & 2) this.irqCounter = this.irqLatch; }
      else if (r === 0xf002) this.irqEnabled = false;
    }
    clockIrqCounter() {
      if (!this.irqEnabled) return;
      if (this.irqCounter === 0xff) { this.irqCounter = this.irqLatch; this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL); }
      else this.irqCounter++;
    }
  };
}

// --- Irem G-101 (32) ---
class Mapper32 extends Base {
  constructor(nes) { super(nes); this.swap = 0; this.prg = [0, 0]; }
  init() { this.initPrg8FixedLast(); }
  applyPrg() {
    if (this.swap) { this.prg8(this.prg[0], 0xc000); this.prg8(this.nes.rom.romCount * 2 - 2, 0x8000); }
    else { this.prg8(this.prg[0], 0x8000); this.prg8(this.nes.rom.romCount * 2 - 2, 0xc000); }
    this.prg8(this.prg[1], 0xa000);
  }
  reg(a, v) {
    if (a >= 0x8000 && a < 0x9000) { this.prg[0] = v & 0x3f; this.applyPrg(); }
    else if (a >= 0x9000 && a < 0xa000) { this.swap = v & 2; this.mirror(v & 1 ? this.H : this.V); this.applyPrg(); }
    else if (a >= 0xa000 && a < 0xb000) { this.prg[1] = v & 0x3f; this.applyPrg(); }
    else if (a >= 0xb000) { const i = (a >> 12) - 0xb; this.chr1(v, i * 0x400); }
  }
}

// --- Taito TC0190 (33) / TC0350 (48) ---
class Mapper33 extends IrqBase {
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0x9000) { this.prg8(v & 0x3f, 0x8000); this.mirror(v & 0x40 ? this.H : this.V); }
    else if (a >= 0x9000 && a < 0xa000) this.prg8(v & 0x3f, 0xa000);
    else if (a >= 0xa000 && a < 0xc000) this.chr2(v, ((a >> 12) - 0xa) * 0x800);
    else if (a >= 0xc000) this.chr1(v, ((a >> 12) - 0xc) * 0x400 + 0x1000);
  }
}
class Mapper48 extends Mapper33 {
  reg(a, v) {
    if (a >= 0xc000 && a < 0xd000) this.irqLatch = v;
    else if (a >= 0xd000 && a < 0xe000) { this.irqCounter = this.irqLatch; this.irqEnabled = true; }
    else if (a >= 0xe000) this.irqEnabled = false;
    else super.reg(a, v);
  }
}

// --- Caltron 6-in-1 (41) ---
class Mapper41 extends Base {
  writeLow(a, v) {
    if (a >= 0x6000 && a < 0x6800) {
      this.prg32((v >> 3) & 3);
      this.chr8(v & 7);
      this.mirror(v & 0x20 ? this.H : this.V);
    } else super.write(a, v);
  }
  init() { this.initPrg32(); }
}

// --- Mapper 42 ---
class Mapper42 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) {
    if (a >= 0xe000) { this.prg32(v & 0xf); this.mirror(v & 0x20 ? this.H : this.V); }
    else if (a >= 0x8000 && a < 0xa000) this.chr8(v & 0xf);
  }
}

// --- Rumblestation (46) ---
class Mapper46 extends Base {
  writeLow(a, v) {
    if (a >= 0x6000 && a < 0x8000) { this.outer = v; this.apply(); }
    else super.write(a, v);
  }
  apply() {
    const o = this.outer || 0;
    this.prg32((o >> 4) & 0xf);
    this.chr8(((o & 0xf) << 3) | (this.inner || 0));
  }
  reg(a, v) { this.inner = v & 7; this.mirror(v & 8 ? this.H : this.V); this.apply(); }
  init() { this.outer = 0; this.inner = 0; this.apply(); }
}

// --- Tengen RAMBO-1 (64), MMC3-like ---
class Mapper64 extends Mapper4 {
  executeCommand(command, value) {
    if (command === 8) { this.load1kVromBank(value, 0x1000); return; }
    if (command === 9) { this.load1kVromBank(value, 0x1400); return; }
    super.executeCommand(command, value);
  }
  write(address, value) {
    if (address >= 0x8000 && (address & 0xe001) === 0x8000) {
      this.command = value & 0xf;
      const tmp = (value >> 6) & 1;
      if (tmp !== this.prgAddressSelect) this.prgAddressChanged = true;
      this.prgAddressSelect = tmp;
      this.chrAddressSelect = (value >> 7) & 1;
      return;
    }
    super.write(address, value);
  }
}

// --- Irem H3001 (65) ---
class Mapper65 extends IrqBase {
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0x9000) this.prg8(v, 0x8000);
    else if (a >= 0xa000 && a < 0xb000) this.prg8(v, 0xa000);
    else if (a >= 0xc000 && a < 0xd000) this.prg8(v, 0xc000);
    else if (a >= 0xb000 && a < 0xc000) this.chr1(v, ((a >> 8) & 7) * 0x400);
    else if (a >= 0x9000 && a < 0xa000) {
      const sub = (a >> 8) & 0xf;
      if (sub === 0) this.irqEnabled = !!(v & 0x80);
      else if (sub === 3) this.irqCounter = this.irqLatch;
      else if (sub === 4) this.irqLatch = (this.irqLatch & 0xff) | (v << 8);
      else if (sub === 5) this.irqLatch = (this.irqLatch & 0xff00) | v;
      else if (sub === 8) this.mirror(v & 1 ? this.H : this.V);
    }
  }
  clockIrqCounter() {
    if (!this.irqEnabled) return;
    this.irqCounter = (this.irqCounter - 1) & 0xffff;
    if (this.irqCounter === 0xffff) this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL);
  }
}

// --- Sunsoft-3 (67) ---
class Mapper67 extends IrqBase {
  init() { this.initPrg16FixedLast(); }
  reg(a, v) {
    const r = (a >> 11) & 0xf;
    if (r < 4) this.chr2(v, r * 0x800);
    else if (r === 4) this.mirror([this.V, this.H, this.S0, this.S1][v & 3]);
    else if (r === 5) { this.irqEnabled = !!(v & 0x10); this.irqCounter = this.irqLatch; }
    else if (r === 6) this.irqLatch = (this.irqLatch & 0xff) | (v << 8);
    else if (r === 7) this.irqLatch = (this.irqLatch & 0xff00) | v;
    else if (r === 15) this.prg16(v & 0xf, 0x8000);
  }
  clockIrqCounter() {
    if (!this.irqEnabled) return;
    this.irqCounter = (this.irqCounter - 1) & 0xffff;
    if (this.irqCounter === 0xffff) this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL);
  }
}

// --- Sunsoft-4 (68) ---
class Mapper68 extends Base {
  init() { this.initPrg16FixedLast(); }
  reg(a, v) {
    const r = (a >> 12) & 0xf;
    if (r >= 8 && r < 0xc) this.chr2(v & 0x7f, (r - 8) * 0x800);
    else if (r === 0xc) { /* nametable CHR */ }
    else if (r === 0xe) this.mirror([this.V, this.H, this.S0, this.S1][v & 3]);
    else if (r === 0xf) this.prg16(v & 0xf, 0x8000);
  }
}

// --- Sunsoft FME-7 (69), no expansion audio ---
class Mapper69 extends IrqBase {
  constructor(nes) { super(nes); this.cmd = 0; this.irqCount16 = 0; }
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0xa000) this.cmd = v & 0xf;
    else if (a >= 0xa000 && a < 0xc000) {
      const c = this.cmd;
      if (c < 8) this.chr1(v, c * 0x400);
      else if (c === 8) { if (!(v & 0x40)) this.prg8(v & 0x3f, 0x6000); }
      else if (c >= 9 && c <= 11) this.prg8(v & 0x3f, 0x8000 + (c - 9) * 0x2000);
      else if (c === 12) this.mirror([this.V, this.H, this.S0, this.S1][v & 3]);
      else if (c === 13) { this.irqEnabled = !!(v & 1); }
      else if (c === 14) this.irqCount16 = (this.irqCount16 & 0xff00) | v;
      else if (c === 15) this.irqCount16 = (this.irqCount16 & 0xff) | (v << 8);
    }
  }
  clockIrqCounter() {
    if (!this.irqEnabled) return;
    this.irqCount16 = (this.irqCount16 - 113) & 0xffff;
    if (this.irqCount16 > 0xff00) this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL);
  }
}

// --- Simple PRG16+CHR8 (70, 72, 92, 152, 184) variants ---
class Mapper70 extends Base {
  reg(a, v) { this.prg16((v >> 4) & 0xf, 0x8000); this.chr8(v & 0xf); this.mirror(v & 0x80 ? this.H : this.V); }
}
class Mapper72 extends Base {
  reg(a, v) { this.prg16(v & 0xf, 0x8000); this.chr8((v >> 4) & 0xf); }
}
class Mapper92 extends Base {
  reg(a, v) { this.prg16((v >> 4) & 0xf, 0x8000); this.chr8(v & 0xf); }
}
class Mapper152 extends Base {
  reg(a, v) { this.prg16((v >> 4) & 0xf, 0x8000); this.chr8(v & 0xf); this.mirror(v & 0x80 ? this.S1 : this.S0); }
}
class Mapper184 extends Base {
  reg(a, v) { this.chr4(v & 7, 0); this.chr4((v >> 4) & 7, 0x1000); }
  init() { this.initPrg32(); }
}

// --- Konami VRC3 (73) ---
class Mapper73 extends IrqBase {
  constructor(nes) { super(nes); this.irqVal = 0; }
  init() { this.initPrg16FixedLast(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0x9000) this.prg16(v & 0x7, 0x8000);
    else if (a >= 0xc000 && a < 0xd000) {
      const sub = a & 3;
      if (sub === 0) this.irqVal = (this.irqVal & 0xfff0) | (v & 0xf);
      else if (sub === 1) this.irqVal = (this.irqVal & 0xff0f) | ((v & 0xf) << 4);
      else if (sub === 2) this.irqVal = (this.irqVal & 0xf0ff) | ((v & 0xf) << 8);
      else this.irqVal = (this.irqVal & 0x0fff) | ((v & 0xf) << 12);
    } else if (a >= 0xd000 && a < 0xe000) { this.irqEnabled = !!(v & 2); if (v & 2) this.irqCounter = this.irqVal; }
    else if (a >= 0xe000) this.irqEnabled = false;
  }
  clockIrqCounter() {
    if (!this.irqEnabled) return;
    this.irqCounter = (this.irqCounter + 1) & 0xffff;
    if (this.irqCounter === 0) { this.irqCounter = this.irqVal; this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL); }
  }
}

// --- Konami VRC1 (75) ---
class Mapper75 extends Base {
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0x9000) this.prg8(v & 0xf, 0x8000);
    else if (a >= 0xa000 && a < 0xb000) this.prg8(v & 0xf, 0xa000);
    else if (a >= 0xc000 && a < 0xd000) this.prg8(v & 0xf, 0xc000);
    else if (a >= 0xe000) { this.chr4(v & 0xf, 0); this.chr4((v >> 4) & 0xf, 0x1000); }
    else if (a >= 0x9000 && a < 0xa000) this.mirror(v & 0x10 ? this.H : this.V);
  }
}

// --- Namco 109 (76) ---
class Mapper76 extends Base {
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0x9000) this.cmd = v & 7;
    else if (a >= 0xa000) {
      const c = this.cmd || 0;
      if (c < 2) this.chr2(v, c * 0x800);
      else if (c < 6) this.chr1(v, 0x1000 + (c - 2) * 0x400);
      else this.prg8(v & 0x3f, 0x8000 + (c - 6) * 0x2000);
    }
  }
}

// --- Irem 74HC161 (77) ---
class Mapper77 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) { this.prg32((v >> 4) & 0xf); this.chr8(v & 0xf); }
}

// --- Irem 74HC161/32 (78) ---
class Mapper78 extends Base {
  reg(a, v) {
    this.prg16((v >> 4) & 0xf, 0x8000);
    this.chr8(v & 0xf);
    this.mirror(v & 8 ? this.H : this.V);
  }
}

// --- Taito X1-005 (80, 207) ---
class Mapper80 extends Base {
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x7ef0 && a < 0x7f00) this.chr2(v, ((a & 0xf) >> 1) * 0x800);
    else if (a >= 0x7fe0 && a < 0x7ff0) this.prg8(v & 0x3f, 0x8000 + ((a & 0xf) >> 1) * 0x2000);
    else if (a === 0x7ff0) this.mirror(v & 1 ? this.H : this.V);
  }
  writeLow(a, v) { if (a >= 0x7e00) this.reg(a, v); else super.write(a, v); }
}

// --- Taito X1-017 (82) ---
class Mapper82 extends Base {
  init() { this.initPrg8FixedLast(); }
  writeLow(a, v) {
    if (a >= 0x7e00 && a < 0x7f00) {
      const i = a & 0xf;
      if (i < 8) this.chr1(v, i * 0x400);
      else if (i < 0xc) this.prg8(v & 0x3f, 0x8000 + (i - 8) * 0x2000);
      else if (i === 0xc) this.mirror(v & 1 ? this.H : this.V);
    } else super.write(a, v);
  }
}

// --- Konami VRC7 (85), no expansion audio ---
class Mapper85 extends IrqBase {
  constructor(nes) { super(nes); this.chr = new Array(8).fill(0); }
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0x9000) this.prg8(v & 0x3f, 0x8000);
    else if (a >= 0xa000 && a < 0xb000) this.prg8(v & 0x3f, 0xa000);
    else if (a >= 0xc000 && a < 0xd000) this.prg8(v & 0x3f, 0xc000);
    else if (a >= 0xe000) {
      const i = ((a >> 12) - 0xe) * 4 + ((a >> 3) & 1) * 2 + (a & 1);
      if (i < 8) { this.chr[i] = v; this.chr1(v, i * 0x400); }
    } else if (a >= 0x9000 && a < 0xa000) {
      const sub = (a >> 3) & 3;
      if (sub === 0) this.mirror([this.V, this.H, this.S0, this.S1][v & 3]);
      else if (sub === 1) this.irqLatch = v;
      else if (sub === 2) { this.irqEnabled = !!(v & 2); if (v & 2) this.irqCounter = this.irqLatch; }
      else this.irqEnabled = false;
    }
  }
  clockIrqCounter() {
    if (!this.irqEnabled) return;
    if (this.irqCounter === 0xff) { this.irqCounter = this.irqLatch; this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL); }
    else this.irqCounter++;
  }
}

// --- Jaleco JF-13 (86) ---
class Mapper86 extends Base {
  reg(a, v) { this.prg16((v >> 4) & 3, 0x8000); this.chr8(v & 0xf); this.mirror(v & 0x40 ? this.H : this.V); }
}

// --- Jaleco JF-10 (87) / JF-14 (89) ---
class Mapper87 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) { this.chr8(((v & 1) << 1) | ((v >> 1) & 1)); }
}
class Mapper89 extends Base {
  reg(a, v) { this.prg16((v >> 4) & 7, 0x8000); this.chr8(v & 0xf); this.mirror(v & 0x80 ? this.S1 : this.S0); }
}

// --- Jaleco JF-19 (91) ---
class Mapper91 extends Base {
  init() { this.initPrg8FixedLast(); }
  reg(a, v) {
    if (a >= 0x6000 && a < 0x7000) this.chr2(v, ((a >> 8) & 3) * 0x800);
    else if (a >= 0x7000 && a < 0x8000) { this.prg8(v & 0x3f, 0x8000); this.mirror(v & 0x40 ? this.H : this.V); }
  }
  writeLow(a, v) { if (a >= 0x6000) this.reg(a, v); else super.write(a, v); }
}

// --- Sunsoft-2 (93) ---
class Mapper93 extends Base {
  reg(a, v) { this.prg16((v >> 4) & 7, 0x8000); this.chr8(v & 7); }
}

// --- Mapper 95 (Namco 108 variant) = Mapper206 family handled by MMC3 clone below

// --- Oeka Kids (96) ---
class Mapper96 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) { this.prg32((v >> 2) & 3); this.chr4(v & 3, 0x1000); this.mirror(v & 0x20 ? this.S1 : this.S0); }
}

// --- Irem TAM-S1 (97) ---
class Mapper97 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) { this.prg32((v >> 4) & 0xf); this.chr8(v & 0xf); this.mirror(v & 0x80 ? this.H : this.V); }
}

// --- NES-EVENT (105), MMC1-like simplified ---
class Mapper105 extends Base {
  constructor(nes) { super(nes); this.shift = 0; this.count = 0; }
  reg(a, v) {
    if (v & 0x80) { this.shift = 0; this.count = 0; return; }
    this.shift = (this.shift >> 1) | ((v & 1) << 4);
    if (++this.count === 5) {
      const val = this.shift; this.shift = 0; this.count = 0;
      const r = (a >> 13) & 3;
      if (r === 0) this.mirror([this.S0, this.S1, this.V, this.H][val & 3]);
      else if (r === 3) this.prg16(val & 0xf, 0x8000);
    }
  }
}

// --- Magic Series (107) ---
class Mapper107 extends Base {
  reg(a, v) { this.prg16((v >> 4) & 7, 0x8000); this.chr8(v & 0xf); this.mirror(v & 0x80 ? this.H : this.V); }
}

// --- GTROM (111): PRG32 + CHR RAM bank + LEDs ---
class Mapper111 extends Base {
  constructor(nes) { super(nes); this.chrBanks = [new Uint8Array(0x2000), new Uint8Array(0x2000)]; this.chrBank = 0; }
  init() { this.initPrg32(); }
  reg(a, v) {
    this.prg32(v & 0xf);
    const chr = (v >> 4) & 1;
    if (chr !== this.chrBank) {
      const ppu = this.nes.ppu;
      this.chrBanks[this.chrBank].set(ppu.vramMem.subarray(0, 0x2000));
      this.chrBank = chr;
      ppu.vramMem.set(this.chrBanks[chr], 0);
      for (let t = 0; t < 512; t++) ppu.ptTile[t].setBuffer(ppu.vramMem.subarray(t * 16, t * 16 + 16));
    }
  }
}

// --- HES (113) ---
class Mapper113 extends Base {
  reg(a, v) { this.prg16((v >> 3) & 0x1f, 0x8000); this.chr8(v & 7); this.mirror(v & 0x80 ? this.H : this.V); }
}

// --- MMC3 clones with CHR/mirroring tweaks: 154, 155, 189, 192, 206 ---
class Mapper206 extends Mapper4 {
  write(address, value) {
    if (address >= 0x8000 && (address & 0xe001) === 0xa000) return; // no mirroring reg
    super.write(address, value);
  }
}

// --- Mapper 185 (CNROM with CHR disable) ---
class Mapper185 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) { this.chr8((v >> 4) & 7); }
}

// --- Action 52 (228) ---
class Mapper228 extends Base {
  reg(a, v) {
    const prg = ((a >> 6) & 0x3c) | ((a >> 11) & 3);
    this.prg32(prg);
    this.chr8(((a >> 2) & 0xc) | (a & 3));
    this.mirror(a & 0x800 ? this.H : this.V);
  }
  init() { this.initPrg32(); }
}

// --- Camerica Quattro (232) ---
class Mapper232 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) {
    if (a >= 0x8000 && a < 0xc000) this.prg32(((v & 0x18) >> 2) | (v & 3));
    else if (a >= 0xc000) this.chr8(v & 7);
  }
}

// --- Magic Floor (218) ---
class Mapper218 extends Base {
  init() { this.initPrg32(); }
  reg(a, v) { /* CHR RAM nametable tricks; PRG fixed */ }
}

export default {
  10: Mapper10, 13: Mapper13, 15: Mapper15, 18: Mapper18, 19: Mapper19,
  21: makeVrc24(1, false, 1), 22: makeVrc24(0, false, 2), 23: makeVrc24(2, false, 1), 25: makeVrc24(1, false, 2, 0),
  24: makeVrc6(0), 26: makeVrc6(1),
  32: Mapper32, 33: Mapper33, 41: Mapper41, 42: Mapper42, 46: Mapper46, 48: Mapper48,
  64: Mapper64, 65: Mapper65, 67: Mapper67, 68: Mapper68, 69: Mapper69,
  70: Mapper70, 72: Mapper72, 73: Mapper73, 75: Mapper75, 76: Mapper76, 77: Mapper77,
  78: Mapper78, 80: Mapper80, 82: Mapper82, 85: Mapper85, 86: Mapper86, 87: Mapper87,
  89: Mapper89, 91: Mapper91, 92: Mapper92, 93: Mapper93, 96: Mapper96, 97: Mapper97,
  105: Mapper105, 107: Mapper107, 111: Mapper111, 113: Mapper113,
  152: Mapper152, 154: Mapper4, 155: Mapper4, 184: Mapper184, 185: Mapper185,
  189: Mapper4, 192: Mapper4, 206: Mapper206, 207: Mapper80,
  218: Mapper218, 228: Mapper228, 232: Mapper232,
  252: class extends makeVrc24(2, false, 1) {
    canWriteChr(a) { const b = this.chr[a >> 10]; return b === 6 || b === 7; }
    chr1(bank, addr) {
      // CHR bank numbers 6 and 7 are CHR-RAM (2 KiB), wherever mapped.
      const page = addr >> 10;
      this.ramPages = this.ramPages || [new Uint8Array(0x400), new Uint8Array(0x400)];
      this.ramBank = this.ramBank || {};
      const prev = this.ramBank[page];
      if (prev === 6 || prev === 7) {
        this.ramPages[prev - 6].set(this.nes.ppu.vramMem.subarray(addr, addr + 0x400));
      }
      this.ramBank[page] = bank;
      if (bank === 6 || bank === 7) {
        for (let s = 0; s < 8; s++) {
          if (s !== page && this.ramBank[s] === bank) {
            this.ramPages[bank - 6].set(
              this.nes.ppu.vramMem.subarray(s * 0x400, s * 0x400 + 0x400));
          }
        }
        this.nes.ppu.vramMem.set(this.ramPages[bank - 6], addr);
        for (let i = 0; i < 64; i++) {
          this.nes.ppu.ptTile[(addr >> 4) + i].setBuffer(
            this.nes.ppu.vramMem.subarray(addr + i * 16, addr + i * 16 + 16));
        }
      } else {
        super.chr1(bank, addr);
      }
    }
    reg(a, v) {
      if (a >= 0xf000) {
        if (a & 0x400) { this.irqEnabled = !!this.irqEnableAfterAck; return; }
        const sub = (a >> 2) & 3;
        if (sub === 0) this.irqLatch = (this.irqLatch & 0xf0) | (v & 0xf);
        else if (sub === 1) this.irqLatch = (this.irqLatch & 0xf) | (v << 4);
        else if (sub === 2) { this.irqEnableAfterAck = v & 1; this.irqEnabled = !!(v & 2); if (v & 2) this.irqCounter = (this.irqLatch + 16) & 0xff; }
        else this.irqEnabled = !!this.irqEnableAfterAck;
        return;
      }
      super.reg(a, v);
    }
  },
  253: class extends makeVrc24(2, false, 1) { canWriteChr(a) { return a >= 0x1000 && a < 0x1800; } },
};
