import { runBars } from './vendor/makefun-bars.ts';
import type { OrderInput } from './vendor/makefun-bars.ts';

await runBars({
  onBatch(state, batch) {
    if (state.warmingUp) return [];
    const orders: OrderInput[] = [];
    const equity = Number(state.equity);
    const target = equity / 4;
    const available = new Set(batch.bars.map((bar) => bar.symbol));
    const symbols = state.hello.symbols.filter((s) => available.has(s.symbol));
    let cash = Number(state.cash);
    const min = Number(state.hello.fees.min_notional_quote_units);
    const cap = state.hello.caps.max_orders_per_bar;
    const values = new Map(symbols.map((s) => [s.symbol, Number(state.value(s.symbol, state.positions.get(s.symbol)?.qty ?? 0n))]));

    // Establish the initial equal-weight portfolio as prices become available.
    if (state.positions.size === 0 && cash > equity * 0.9) {
      for (const s of symbols) {
        const amount = Math.floor(Math.min(target, equity * state.hello.caps.max_weight_bps / 10000, cash));
        if (amount >= min && orders.length < cap) {
          orders.push({ side: 'buy', symbol: s.symbol, notional_quote_units: amount, max_slippage_bps: 100 });
          cash -= amount;
        }
      }
      return orders;
    }

    if (!symbols.some((s) => Math.abs(values.get(s.symbol)! / equity - 0.25) > 0.0002)) return orders;
    for (const s of symbols) {
      const value = values.get(s.symbol)!;
      const position = state.positions.get(s.symbol);
      if (!position || value <= target || orders.length >= cap) continue;
      const slice = Math.min(value - target, 25_000_000);
      const qty = Math.floor(Number(position.qty) * slice / value);
      if (slice >= min && qty > 0) orders.push({ side: 'sell', symbol: s.symbol, qty, max_slippage_bps: 100 });
    }
    for (const s of symbols) {
      const value = values.get(s.symbol)!;
      const amount = Math.floor(Math.min(target - value, 25_000_000, cash, Number(state.weightRoom(s.symbol))));
      if (amount >= min && orders.length < cap) {
        orders.push({ side: 'buy', symbol: s.symbol, notional_quote_units: amount, max_slippage_bps: 100 });
        cash -= amount;
      }
    }
    return orders;
  },
});
