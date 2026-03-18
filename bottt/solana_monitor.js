require('dotenv').config();
const { Connection, PublicKey } = require('@solana/web3.js');
const { sendPurchaseAlert } = require('./bot');

const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const MINT_ADDRESS = process.env.SOLANA_MINT_ADDRESS || process.env.PUMPFUN_COIN_ADDRESS || null;
const POLL_INTERVAL = parseInt(process.env.SOL_POLL_INTERVAL_MS || '10000', 10); // default 10s
const MIN_TOKEN_TRANSFER = parseFloat(process.env.MIN_TOKEN_TRANSFER || process.env.MIN_PURCHASE_AMOUNT_SOL || '0.01');
const SOLANA_RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';

class SolanaMonitor {
  constructor() {
    this.isRunning = false;
    this.connection = null;
    this.pollInterval = null;
    this.balances = new Map(); // accountPubkey -> BigInt(amount)
    this.decimals = 0;
    this.mintPubkey = null;
  }

  async start() {
    if (this.isRunning) return;
    if (!MINT_ADDRESS) {
      console.error('❌ SOLANA_MINT_ADDRESS not configured in .env');
      return;
    }

    this.isRunning = true;
    this.mintPubkey = new PublicKey(MINT_ADDRESS);
    this.connection = new Connection(SOLANA_RPC, 'confirmed');

    console.log(`🚀 SolanaMonitor starting for mint ${this.mintPubkey.toBase58()} (RPC ${SOLANA_RPC})`);

    // Try to fetch mint decimals (parsed)
    try {
      const mintInfo = await this.connection.getParsedAccountInfo(this.mintPubkey);
      if (mintInfo && mintInfo.value && mintInfo.value.data && mintInfo.value.data.parsed) {
        const info = mintInfo.value.data.parsed.info || {};
        this.decimals = info.decimals || 0;
        console.log('🔢 Detected token decimals:', this.decimals);
      }
    } catch (e) {
      console.debug('⚠️ Could not fetch mint info, defaulting decimals to 0');
    }

  // Initial snapshot
  await this.snapshotBalances();

    // Start polling
    this.pollInterval = setInterval(() => this.checkForTransfers(), POLL_INTERVAL);
    // Also trigger immediate check
    setTimeout(() => this.checkForTransfers(), 1000);
  }

  stop() {
    this.isRunning = false;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.connection = null;
    console.log('🛑 SolanaMonitor stopped');
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      rpc: SOLANA_RPC,
      mint: this.mintPubkey ? this.mintPubkey.toBase58() : null,
      decimals: this.decimals,
      monitoredAccounts: this.balances.size
    };
  }

  async snapshotBalances() {
    try {
      // Use getTokenLargestAccounts to avoid RPC methods restricted by index policies
      const largest = await this.connection.getTokenLargestAccounts(this.mintPubkey);
      this.balances.clear();

      for (const item of largest.value || []) {
        try {
          const acctPub = item.address;
          const parsed = await this.connection.getParsedAccountInfo(new PublicKey(acctPub));
          if (parsed && parsed.value && parsed.value.data && parsed.value.data.parsed) {
            const info = parsed.value.data.parsed.info;
            const amt = BigInt(info.tokenAmount.amount || '0');
            this.balances.set(acctPub, { amount: amt, owner: info.owner });
          }
        } catch (e) {
          // ignore per-account errors
        }
      }

      console.log(`📦 Snapshot taken (largest accounts): ${this.balances.size} token accounts for mint`);
    } catch (error) {
      console.error('❌ Error snapshotBalances:', error.message || error);
    }
  }

  async checkForTransfers() {
    if (!this.connection || !this.mintPubkey) return;
    try {
      // Use largest accounts as a practical set to monitor (avoids blocked RPC calls)
      const largest = await this.connection.getTokenLargestAccounts(this.mintPubkey);
      for (const item of largest.value || []) {
        try {
          const pub = item.address;
          const parsed = await this.connection.getParsedAccountInfo(new PublicKey(pub));
          if (!parsed || !parsed.value || !parsed.value.data || !parsed.value.data.parsed) continue;
          const info = parsed.value.data.parsed.info;
          const newAmt = BigInt(info.tokenAmount.amount || '0');
          const owner = info.owner || null;
          const prev = this.balances.get(pub);
          const prevAmt = prev ? prev.amount : BigInt(0);

          if (newAmt > prevAmt) {
            const delta = newAmt - prevAmt;
            const decimals = (info.tokenAmount.decimals != null) ? info.tokenAmount.decimals : this.decimals || 0;
            const divisor = BigInt(10) ** BigInt(decimals);
            const tokenAmountFloat = Number(delta) / Number(divisor);

            if (tokenAmountFloat >= MIN_TOKEN_TRANSFER) {
              console.log(`💸 Incoming transfer detected: +${tokenAmountFloat} tokens to ${pub} (owner ${owner})`);

              // Try to find a real transaction signature that caused this increase
              let foundSig = null;
              try {
                const sigs = await this.connection.getSignaturesForAddress(new PublicKey(pub), { limit: 10 });
                for (const s of sigs) {
                  try {
                    const tx = await this.connection.getParsedTransaction(s.signature);
                    if (!tx || !tx.meta || !tx.transaction) continue;
                    // Inspect token transfer instructions
                    const instructions = tx.transaction.message.instructions || [];
                    // parsed instructions may be nested; inspect meta pre/post token balances
                    if (tx.meta && tx.meta.postTokenBalances && tx.meta.preTokenBalances) {
                      // compare balances to find a matching increase for this account
                      const post = tx.meta.postTokenBalances.find(b => b.accountIndex !== undefined && b.owner === owner && b.owner !== null && (b.mint === this.mintPubkey.toBase58()));
                      if (post) {
                        // We will accept this signature as candidate
                        foundSig = s.signature;
                        break;
                      }
                    }
                  } catch (e) {}
                }
              } catch (e) {
                // ignore signature lookup errors
              }

              const purchaseData = {
                wallet: owner || pub,
                amountSOL: '0',
                amountTokens: tokenAmountFloat.toFixed(6),
                tokenSymbol: process.env.SOLANA_TOKEN_SYMBOL || process.env.PUMPFUN_TOKEN_SYMBOL || 'TOKEN',
                txHash: foundSig || (pub + '_' + Date.now()),
                positionPercent: '0',
                marketCap: '',
                usd: '0',
                coinUrl: process.env.SOLANA_EXPLORER_URL || `https://explorer.solana.com/token/${this.mintPubkey.toBase58()}`
              };

              try {
                await sendPurchaseAlert(purchaseData);
              } catch (e) {
                console.error('❌ Error forwarding solana transfer to sendPurchaseAlert:', e && e.message || e);
              }
            }
          }

          // update cache
          this.balances.set(pub, { amount: newAmt, owner });
        } catch (e) {
          // ignore per-account errors
        }
      }
    } catch (error) {
      console.error('❌ Error checkForTransfers:', error.message || error);
    }
  }
}

const monitor = new SolanaMonitor();

// Auto start if configured
if (process.env.AUTO_START_SOLANA_MONITOR === 'true') {
  setTimeout(() => monitor.start(), 5000);
}

process.on('SIGINT', () => {
  monitor.stop();
  process.exit(0);
});

module.exports = monitor;
