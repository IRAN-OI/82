/* eslint-disable no-undef */

// کلاس اصلی تحلیل بازار
class MarketOIAnalysis {
    constructor() {
        this.data = {};
        this.dates = [
            '14040726',
            '14040727',
            '14040728',
            '14040729',
            '14040730',
            '14040803',
            '14040804',
            '14040805',
            '14040806'
        ];
        this.chart = null;
        this.maxDisplayDays = 21;
        this.marketOI = {};
        this.lastSuccessfulDate = null;
    }

    async init() {
        try {
            await this.loadAllData();
            this.calculateMarketOI();
            this.renderChart();
            this.updateStats();
            this.addTooltips();
        } catch (error) {
            console.error('خطا در اجرای برنامه:', error);
        }
    }

    async loadAllData() {
        for (const date of this.dates) {
            try {
                const response = await fetch(`processed_data_${date}.json`);
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const jsonData = await response.json();
                this.data[date] = jsonData;
                this.lastSuccessfulDate = date;
                console.log(`✅ ${date}: ${jsonData.length} نماد بارگذاری شد`);
            } catch (error) {
                console.error(`❌ خطا در بارگذاری ${date}:`, error);
            }
        }
    }

    getDisplayDates() {
        if (this.dates.length > this.maxDisplayDays) {
            return this.dates.slice(-this.maxDisplayDays);
        }
        return this.dates;
    }

    calculateMarketOI() {
        const filteredDates = [];

        for (const date of this.dates) {
            if (!this.data[date]) continue;

            let totalBuyOI = 0;
            let totalSellOI = 0;
            let totalWeight = 0;

            const filteredData = this.data[date].filter(item => (
                item.volume_7days >= (0.6 * item.monthly_volume)
            ));

            filteredData.forEach(item => {
                const weight = item.volume_7days;
                const buyRatio = Number(item.buy_ratio) || 0;
                const sellRatio = Number(item.sell_ratio) || 0;

                const buyOI = buyRatio < 1
                    ? (1 - buyRatio) * weight
                    : -(buyRatio - 1) * weight;

                const sellOI = sellRatio > 1
                    ? (sellRatio - 1) * weight
                    : -(1 - sellRatio) * weight;

                totalBuyOI += buyOI;
                totalSellOI += sellOI;
                totalWeight += weight;
            });

            if (totalWeight > 0) {
                this.marketOI[date] = {
                    buyOI: totalBuyOI / totalWeight,
                    sellOI: totalSellOI / totalWeight,
                    netOI: (totalBuyOI + totalSellOI) / totalWeight,
                    symbolCount: filteredData.length,
                    totalSymbols: this.data[date].length,
                    filteredSymbols: filteredData.length,
                    totalVolume: totalWeight
                };
                filteredDates.push(date);
            }
        }

        if (filteredDates.length > 0) {
            this.dates = filteredDates;
        } else {
            console.warn('⚠️ هیچ تاریخی شرایط فیلتر را ندارد.');
        }
    }

    renderChart(days = 7) {
        const displayDates = this.getDisplayDates().slice(-days);
        const buyData = displayDates.map(date => this.marketOI[date]?.buyOI || 0);
        const sellData = displayDates.map(date => this.marketOI[date]?.sellOI || 0);
        const netData = displayDates.map(date => this.marketOI[date]?.netOI || 0);

        const canvas = document.getElementById('marketChart');
        const tooltip = document.getElementById('marketChartTooltip');

        if (!canvas) {
            console.error('بوم نمودار بازار پیدا نشد');
            return;
        }

        const ctx = canvas.getContext('2d');

        if (this.chart) {
            this.chart.destroy();
        }

        this.chart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: displayDates.map(date => this.formatDate(date)),
                datasets: [
                    {
                        label: 'OI خرید',
                        data: buyData,
                        borderColor: '#22c55e',
                        backgroundColor: 'rgba(34, 197, 94, 0.15)',
                        tension: 0.4,
                        fill: true,
                        pointRadius: 0,
                        borderWidth: 2
                    },
                    {
                        label: 'OI فروش',
                        data: sellData,
                        borderColor: '#ef4444',
                        backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        tension: 0.4,
                        fill: true,
                        pointRadius: 0,
                        borderWidth: 2
                    },
                    {
                        label: 'خالص OI',
                        data: netData,
                        borderColor: '#fbbf24',
                        backgroundColor: 'rgba(251, 191, 36, 0.12)',
                        tension: 0.4,
                        fill: false,
                        pointRadius: 0,
                        borderDash: [6, 6],
                        borderWidth: 2
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        labels: {
                            color: '#cbd5f5'
                        }
                    },
                    tooltip: {
                        enabled: false,
                        external: context => this.handleChartTooltip(context, tooltip)
                    }
                },
                scales: {
                    x: {
                        ticks: {
                            color: '#94a3b8',
                            maxRotation: 0,
                            autoSkipPadding: 12
                        },
                        grid: {
                            color: 'rgba(148, 163, 184, 0.08)'
                        }
                    },
                    y: {
                        ticks: {
                            color: '#94a3b8',
                            callback: value => value.toFixed(3)
                        },
                        grid: {
                            color: 'rgba(148, 163, 184, 0.08)'
                        }
                    }
                }
            }
        });
    }

    handleChartTooltip(context, tooltipEl) {
        const { chart, tooltip } = context;

        if (!tooltipEl) return;

        if (tooltip.opacity === 0) {
            tooltipEl.classList.remove('visible');
            return;
        }

        const index = tooltip.dataPoints?.[0]?.dataIndex;
        const label = tooltip.title?.[0];
        const buy = tooltip.dataPoints?.[0]?.formattedValue;
        const sell = tooltip.dataPoints?.[1]?.formattedValue;
        const net = tooltip.dataPoints?.[2]?.formattedValue;

        if (index == null) return;

        tooltipEl.innerHTML = `
            <h4>${label}</h4>
            <p>OI خرید: <span class="badge buy">${buy}</span></p>
            <p>OI فروش: <span class="badge sell">${sell}</span></p>
            <p>خالص OI: <span class="badge neutral">${net}</span></p>
        `;

        const { offsetLeft: positionX, offsetTop: positionY } = chart.canvas;
        tooltipEl.style.left = `${positionX + tooltip.caretX}px`;
        tooltipEl.style.top = `${positionY + tooltip.caretY - 40}px`;
        tooltipEl.classList.add('visible');
    }

    updateStats() {
        if (!this.lastSuccessfulDate || !this.marketOI[this.lastSuccessfulDate]) return;

        const latest = this.marketOI[this.lastSuccessfulDate];
        const previousDate = this.getPreviousDate(this.lastSuccessfulDate);
        const previous = previousDate ? this.marketOI[previousDate] : null;

        this.setStat('buyOI', latest.buyOI);
        this.setStatChange('buyOIChange', latest.buyOI, previous?.buyOI);

        this.setStat('sellOI', latest.sellOI);
        this.setStatChange('sellOIChange', latest.sellOI, previous?.sellOI);

        this.setStat('netOI', latest.netOI);
        this.setStatChange('netOIChange', latest.netOI, previous?.netOI);

        document.getElementById('buyOILastUpdate').textContent = this.formatDate(this.lastSuccessfulDate);
        document.getElementById('sellOILastUpdate').textContent = this.formatDate(this.lastSuccessfulDate);
        document.getElementById('netOILastUpdate').textContent = this.formatDate(this.lastSuccessfulDate);
        document.getElementById('lastUpdate').textContent = this.formatDate(this.lastSuccessfulDate);

        this.updateMarketTrend();
        this.updateTopSymbols();
    }

    updateMarketTrend() {
        const dates = this.getDisplayDates();
        if (dates.length < 2) return;

        const netValues = dates.map(date => this.marketOI[date]?.netOI || 0);
        const trend = netValues[netValues.length - 1] - netValues[0];
        const element = document.getElementById('marketTrend');
        const daysElement = document.getElementById('marketTrendDays');

        daysElement.textContent = dates.length;
        element.textContent = trend > 0 ? 'صعودی' : trend < 0 ? 'نزولی' : 'خنثی';
        element.className = `stat-value ${trend > 0 ? 'positive' : trend < 0 ? 'negative' : ''}`;
    }

    updateTopSymbols() {
        if (!this.lastSuccessfulDate || !this.data[this.lastSuccessfulDate]) return;

        const latestData = [...this.data[this.lastSuccessfulDate]];
        latestData.sort((a, b) => b.volume_7days - a.volume_7days);

        const topSymbols = latestData.slice(0, 10);
        const container = document.getElementById('topSymbols');

        container.innerHTML = topSymbols.map(symbol => `
            <div class="top-symbol-card">
                <span class="symbol-name">${symbol.symbol}</span>
                <span class="symbol-volume">حجم ۷ روزه: ${this.formatNumber(symbol.volume_7days)}</span>
                <span class="symbol-volume">حجم ۲۱ روزه: ${this.formatNumber(symbol.volume_21days)}</span>
                <span class="badge ${symbol.buy_ratio >= 1 ? 'sell' : 'buy'}">
                    ${symbol.buy_ratio >= 1 ? 'غلبه فروشنده' : 'غلبه خریدار'}
                </span>
            </div>
        `).join('');

        document.getElementById('topVolumeDate').textContent = `تاریخ: ${this.formatDate(this.lastSuccessfulDate)}`;
    }

    addTooltips() {
        const canvas = document.getElementById('marketChart');
        const tooltip = document.getElementById('marketChartTooltip');

        if (!canvas || !tooltip) return;

        canvas.addEventListener('mouseleave', () => {
            tooltip.classList.remove('visible');
        });
    }

    destroyChart() {
        if (this.chart) {
            this.chart.destroy();
            this.chart = null;
        }

        const tooltip = document.getElementById('marketChartTooltip');
        if (tooltip) {
            tooltip.classList.remove('visible');
        }
    }

    setStat(id, value) {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = Number(value).toFixed(3);
        }
    }

    setStatChange(id, current, previous) {
        const element = document.getElementById(id);
        if (!element) return;

        if (previous == null) {
            element.textContent = '—';
            element.className = 'stat-change';
            return;
        }

        const change = current - previous;
        const changePercent = previous === 0 ? 0 : (change / Math.abs(previous)) * 100;

        element.textContent = `${change >= 0 ? '▲' : '▼'} ${change.toFixed(3)} (${changePercent.toFixed(1)}%)`;
        element.className = `stat-change ${change > 0 ? 'positive' : change < 0 ? 'negative' : ''}`;
    }

    getPreviousDate(currentDate) {
        const index = this.dates.indexOf(currentDate);
        if (index > 0) {
            return this.dates[index - 1];
        }
        return null;
    }

    formatDate(date) {
        const year = date.substring(0, 4);
        const month = date.substring(4, 6);
        const day = date.substring(6, 8);
        return `${year}/${month}/${day}`;
    }

    formatNumber(num) {
        if (num == null) return '0';
        return num.toLocaleString('fa-IR');
    }
}

// مدیریت لیست نمادها و نمودار نماد منتخب
class SymbolOIManager {
    constructor(analysis) {
        this.analysis = analysis;
        this.symbolData = [];
        this.filteredSymbols = [];
        this.currentSymbol = null;
        this.currentMA = 2;
        this.symbolChart = null;
    }

    init() {
        if (!this.analysis.lastSuccessfulDate) {
            console.warn('هیچ داده‌ای برای مدیریت نمادها موجود نیست.');
            return;
        }

        this.symbolData = [...this.analysis.data[this.analysis.lastSuccessfulDate]];
        this.filteredSymbols = [...this.symbolData];

        this.renderTable();
        this.updateSummary();
        this.initSearch();
        this.initMAControls();
        this.initChart();
    }

    initSearch() {
        const searchInput = document.getElementById('symbolSearch');
        if (!searchInput) return;

        searchInput.addEventListener('input', () => {
            const query = searchInput.value.trim();
            this.filterSymbols(query);
        });
    }

    initMAControls() {
        const buttons = document.querySelectorAll('.ma-controls .chip-button');
        buttons.forEach(button => {
            button.addEventListener('click', () => {
                buttons.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');

                this.currentMA = Number(button.dataset.ma) || 2;
                if (this.currentSymbol) {
                    this.updateSymbolChart(this.currentSymbol);
                }
            });
        });
    }

    initChart() {
        const canvas = document.getElementById('symbolChart');
        if (!canvas) return;

        this.symbolChart = new Chart(canvas.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    {
                        label: 'OI خرید',
                        data: [],
                        borderColor: '#22c55e',
                        tension: 0.4,
                        fill: false
                    },
                    {
                        label: 'OI فروش',
                        data: [],
                        borderColor: '#ef4444',
                        tension: 0.4,
                        fill: false
                    },
                    {
                        label: 'خالص OI',
                        data: [],
                        borderColor: '#fbbf24',
                        borderDash: [6, 6],
                        tension: 0.4,
                        fill: false
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: {
                            color: '#cbd5f5'
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: context => `${context.dataset.label}: ${context.parsed.y.toFixed(3)}`
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: {
                            color: '#94a3b8'
                        },
                        grid: {
                            color: 'rgba(148, 163, 184, 0.08)'
                        }
                    },
                    y: {
                        ticks: {
                            color: '#94a3b8',
                            callback: value => value.toFixed(3)
                        },
                        grid: {
                            color: 'rgba(148, 163, 184, 0.08)'
                        }
                    }
                }
            }
        });

        const tooltip = document.getElementById('symbolChartTooltip');
        if (tooltip && canvas) {
            canvas.addEventListener('mouseleave', () => {
                tooltip.classList.remove('visible');
            });
        }
    }

    filterSymbols(query) {
        if (!query) {
            this.filteredSymbols = [...this.symbolData];
        } else {
            const lowerQuery = query.toLowerCase().replace(/[آإأ]/g, 'ا');
            this.filteredSymbols = this.symbolData.filter(symbol =>
                symbol.symbol && symbol.symbol.toLowerCase().includes(lowerQuery)
            );
        }

        this.renderTable();
        this.updateSummary();
    }

    renderTable() {
        const tableBody = document.getElementById('symbolsTableBody');
        const symbolCount = document.getElementById('symbolCount');

        if (!tableBody || !symbolCount) return;

        symbolCount.textContent = this.filteredSymbols.length.toLocaleString('fa-IR');

        if (this.filteredSymbols.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6">نمادی مطابق جستجو یافت نشد.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = this.filteredSymbols.map(symbol => `
            <tr data-symbol="${symbol.symbol}">
                <td>${symbol.symbol}</td>
                <td>${symbol.pm_ratio?.toFixed(2) ?? '—'}</td>
                <td>${(symbol.first_ceiling_diff_percent ?? 0).toFixed(2)}%</td>
                <td>
                    <span class="badge ${this.getRiskBadgeClass(symbol.risk_level)}">
                        ${symbol.risk_level ?? 'نامشخص'}
                    </span>
                </td>
                <td>${this.analysis.formatNumber(symbol.volume_7days)}</td>
                <td>${this.analysis.formatNumber(symbol.volume_21days)}</td>
            </tr>
        `).join('');

        tableBody.querySelectorAll('tr').forEach(row => {
            row.addEventListener('click', () => {
                const symbol = row.getAttribute('data-symbol');
                this.handleSymbolSelect(symbol);
            });
        });
    }

    handleSymbolSelect(symbol) {
        this.currentSymbol = symbol;
        this.updateSymbolChart(symbol);

        const statusElement = document.getElementById('symbolChartStatus');
        if (statusElement) {
            statusElement.textContent = `نمودار OI نماد ${symbol}`;
        }
    }

    updateSymbolChart(symbol) {
        if (!this.symbolChart || !symbol) return;

        const symbolHistory = this.getSymbolHistory(symbol);
        if (!symbolHistory || symbolHistory.length === 0) {
            console.warn(`هیچ داده‌ای برای نماد ${symbol} یافت نشد.`);
            return;
        }

        const labels = symbolHistory.map(entry => this.analysis.formatDate(entry.date));
        const buyData = symbolHistory.map(entry => entry.buyOI);
        const sellData = symbolHistory.map(entry => entry.sellOI);
        const netData = symbolHistory.map(entry => entry.netOI);

        this.symbolChart.data.labels = labels;
        this.symbolChart.data.datasets[0].data = this.applyMovingAverage(buyData, this.currentMA);
        this.symbolChart.data.datasets[1].data = this.applyMovingAverage(sellData, this.currentMA);
        this.symbolChart.data.datasets[2].data = this.applyMovingAverage(netData, this.currentMA);

        this.symbolChart.update();
    }

    getSymbolHistory(symbol) {
        const history = [];

        for (const date of this.analysis.dates) {
            const dayData = this.analysis.data[date];
            if (!dayData) continue;

            const symbolData = dayData.find(item => item.symbol === symbol);
            if (!symbolData) continue;

            const buyRatio = Number(symbolData.buy_ratio) || 0;
            const sellRatio = Number(symbolData.sell_ratio) || 0;
            const weight = Number(symbolData.volume_7days) || 0;

            const buyOI = buyRatio < 1
                ? (1 - buyRatio) * weight
                : -(buyRatio - 1) * weight;

            const sellOI = sellRatio > 1
                ? (sellRatio - 1) * weight
                : -(1 - sellRatio) * weight;

            const netOI = buyOI + sellOI;

            history.push({
                date,
                buyOI,
                sellOI,
                netOI
            });
        }

        return history;
    }

    applyMovingAverage(data, windowSize) {
        if (windowSize <= 1) return data;

        const result = [];
        for (let i = 0; i < data.length; i++) {
            const start = Math.max(0, i - windowSize + 1);
            const window = data.slice(start, i + 1);
            const average = window.reduce((sum, value) => sum + value, 0) / window.length;
            result.push(average);
        }
        return result;
    }

    updateSummary() {
        if (this.filteredSymbols.length === 0) {
            document.getElementById('avgBuy').textContent = '0.000';
            document.getElementById('avgSell').textContent = '0.000';
            document.getElementById('avgVol7').textContent = '0';
            document.getElementById('avgVol21').textContent = '0';
            return;
        }

        const totals = this.filteredSymbols.reduce((acc, symbol) => {
            acc.buy += Number(symbol.buy_ratio || 0);
            acc.sell += Number(symbol.sell_ratio || 0);
            acc.vol7 += Number(symbol.volume_7days || 0);
            acc.vol21 += Number(symbol.volume_21days || 0);
            return acc;
        }, { buy: 0, sell: 0, vol7: 0, vol21: 0 });

        const count = this.filteredSymbols.length;

        document.getElementById('avgBuy').textContent = (totals.buy / count).toFixed(3);
        document.getElementById('avgSell').textContent = (totals.sell / count).toFixed(3);
        document.getElementById('avgVol7').textContent = this.analysis.formatNumber(totals.vol7 / count);
        document.getElementById('avgVol21').textContent = this.analysis.formatNumber(totals.vol21 / count);
    }

    getRiskBadgeClass(riskLevel) {
        if (!riskLevel) return 'neutral';
        const normalized = riskLevel.trim().toLowerCase();
        if (normalized.includes('کم')) return 'buy';
        if (normalized.includes('زیاد')) return 'sell';
        return 'neutral';
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 شروع تحلیل داده‌ها...');
    const analysis = new MarketOIAnalysis();
    await analysis.init();
    const symbolManager = new SymbolOIManager(analysis);
    symbolManager.init();

    document.querySelectorAll('.chart-controls .chip-button').forEach(button => {
        button.addEventListener('click', () => {
            document.querySelectorAll('.chart-controls .chip-button').forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            const days = Number(button.dataset.days) || 7;
            analysis.renderChart(days);
        });
    });
});
