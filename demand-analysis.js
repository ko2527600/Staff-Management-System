// Demand Analysis Engine
// Provides intelligent forecasting and analysis for workforce scheduling

class DemandAnalysisEngine {
  constructor(db) {
    this.db = db;
  }

  // ===========================
  // Historical Data Analysis
  // ===========================

  /**
   * Analyze historical demand patterns for a department
   * @param {number} departmentId - Department to analyze
   * @param {number} daysBack - Number of days to look back (default: 90)
   * @returns {Promise<Object>} Analysis results
   */
  async analyzeHistoricalDemand(departmentId, daysBack = 90) {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - daysBack);

    const query = `
      SELECT 
        date,
        hour,
        customer_count,
        sales_amount as sales_volume,
        weather_condition,
        strftime('%w', date) as day_of_week,
        strftime('%H', date || ' ' || printf('%02d:00', hour)) as hour_str
      FROM demand_data 
      WHERE department_id = ? 
        AND date >= ? 
        AND date <= ?
      ORDER BY date, hour
    `;

    return new Promise((resolve, reject) => {
      this.db.all(query, [departmentId, startDate.toISOString().split('T')[0], endDate.toISOString().split('T')[0]], (err, rows) => {
        if (err) {
          reject(err);
          return;
        }

        const analysis = this.processHistoricalData(rows);
        resolve(analysis);
      });
    });
  }

  /**
   * Process raw historical data into meaningful patterns
   * @param {Array} rawData - Raw demand data from database
   * @returns {Object} Processed analysis
   */
  processHistoricalData(rawData) {
    if (!rawData || rawData.length === 0) {
      return this.getEmptyAnalysis();
    }

    const analysis = {
      totalDataPoints: rawData.length,
      dateRange: {
        start: rawData[0].date,
        end: rawData[rawData.length - 1].date
      },
      averages: this.calculateAverages(rawData),
      patterns: {
        hourly: this.analyzeHourlyPatterns(rawData),
        daily: this.analyzeDailyPatterns(rawData),
        weekly: this.analyzeWeeklyPatterns(rawData)
      },
      peaks: this.identifyPeakPeriods(rawData),
      trends: this.calculateTrends(rawData),
      correlations: this.analyzeCorrelations(rawData),
      seasonalTrends: this.detectSeasonalTrends(rawData)
    };

    return analysis;
  }

  /**
   * Calculate basic averages from historical data
   */
  calculateAverages(data) {
    const totals = data.reduce((acc, row) => {
      acc.customers += row.customer_count || 0;
      acc.sales += row.sales_volume || 0;
      acc.count += 1;
      return acc;
    }, { customers: 0, sales: 0, count: 0 });

    return {
      avgCustomersPerHour: totals.count > 0 ? totals.customers / totals.count : 0,
      avgSalesPerHour: totals.count > 0 ? totals.sales / totals.count : 0,
      avgSalesPerCustomer: totals.customers > 0 ? totals.sales / totals.customers : 0
    };
  }

  /**
   * Analyze hourly patterns (0-23 hours)
   */
  analyzeHourlyPatterns(data) {
    const hourlyData = {};
    
    // Initialize all hours
    for (let hour = 0; hour < 24; hour++) {
      hourlyData[hour] = { customers: [], sales: [], count: 0 };
    }

    // Group data by hour
    data.forEach(row => {
      const hour = row.hour;
      if (hourlyData[hour]) {
        hourlyData[hour].customers.push(row.customer_count || 0);
        hourlyData[hour].sales.push(row.sales_volume || 0);
        hourlyData[hour].count++;
      }
    });

    // Calculate averages for each hour
    const patterns = {};
    Object.keys(hourlyData).forEach(hour => {
      const hourData = hourlyData[hour];
      patterns[hour] = {
        avgCustomers: hourData.count > 0 ? hourData.customers.reduce((a, b) => a + b, 0) / hourData.count : 0,
        avgSales: hourData.count > 0 ? hourData.sales.reduce((a, b) => a + b, 0) / hourData.count : 0,
        dataPoints: hourData.count
      };
    });

    return patterns;
  }

  /**
   * Analyze daily patterns (0=Sunday, 6=Saturday)
   */
  analyzeDailyPatterns(data) {
    const dailyData = {};
    
    // Initialize all days
    for (let day = 0; day < 7; day++) {
      dailyData[day] = { customers: [], sales: [], count: 0 };
    }

    // Group data by day of week
    data.forEach(row => {
      const day = parseInt(row.day_of_week);
      if (dailyData[day]) {
        dailyData[day].customers.push(row.customer_count || 0);
        dailyData[day].sales.push(row.sales_volume || 0);
        dailyData[day].count++;
      }
    });

    // Calculate averages for each day
    const patterns = {};
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    
    Object.keys(dailyData).forEach(day => {
      const dayData = dailyData[day];
      patterns[day] = {
        name: dayNames[day],
        avgCustomers: dayData.count > 0 ? dayData.customers.reduce((a, b) => a + b, 0) / dayData.count : 0,
        avgSales: dayData.count > 0 ? dayData.sales.reduce((a, b) => a + b, 0) / dayData.count : 0,
        dataPoints: dayData.count
      };
    });

    return patterns;
  }

  /**
   * Analyze weekly patterns and seasonal trends
   */
  analyzeWeeklyPatterns(data) {
    const weeklyData = {};
    
    data.forEach(row => {
      const date = new Date(row.date);
      const weekKey = this.getWeekKey(date);
      
      if (!weeklyData[weekKey]) {
        weeklyData[weekKey] = { customers: 0, sales: 0, count: 0, week: weekKey };
      }
      
      weeklyData[weekKey].customers += row.customer_count || 0;
      weeklyData[weekKey].sales += row.sales_volume || 0;
      weeklyData[weekKey].count++;
    });

    // Convert to array and calculate averages
    const weeks = Object.values(weeklyData).map(week => ({
      week: week.week,
      avgCustomers: week.count > 0 ? week.customers / week.count : 0,
      avgSales: week.count > 0 ? week.sales / week.count : 0,
      totalCustomers: week.customers,
      totalSales: week.sales,
      dataPoints: week.count
    }));

    return weeks.sort((a, b) => a.week.localeCompare(b.week));
  }

  /**
   * Identify peak and off-peak periods with enhanced analysis
   */
  identifyPeakPeriods(data) {
    const hourlyPatterns = this.analyzeHourlyPatterns(data);
    const dailyPatterns = this.analyzeDailyPatterns(data);

    // Enhanced peak hour identification with multiple criteria
    const hourlyAnalysis = this.analyzeHourlyPeaks(hourlyPatterns);
    const dailyAnalysis = this.analyzeDailyPeaks(dailyPatterns);
    const weeklyAnalysis = this.analyzeWeeklyPeaks(data);

    return {
      hourly: hourlyAnalysis,
      daily: dailyAnalysis,
      weekly: weeklyAnalysis,
      // Legacy format for backward compatibility
      peakHours: hourlyAnalysis.peak.map(h => h.hour),
      offPeakHours: hourlyAnalysis.offPeak.map(h => h.hour),
      peakDays: dailyAnalysis.peak,
      offPeakDays: dailyAnalysis.offPeak,
      recommendations: this.generatePeakPeriodRecommendations(hourlyAnalysis, dailyAnalysis)
    };
  }

  /**
   * Analyze hourly peaks with statistical methods
   */
  analyzeHourlyPeaks(hourlyPatterns) {
    const hourlyValues = Object.entries(hourlyPatterns)
      .map(([hour, pattern]) => ({
        hour: parseInt(hour),
        customers: pattern.avgCustomers,
        sales: pattern.avgSales,
        dataPoints: pattern.dataPoints
      }))
      .filter(h => h.dataPoints > 0)
      .sort((a, b) => b.customers - a.customers);

    if (hourlyValues.length === 0) {
      return { peak: [], moderate: [], offPeak: [], analysis: 'No data available' };
    }

    // Calculate statistical thresholds
    const customerValues = hourlyValues.map(h => h.customers);
    const mean = customerValues.reduce((sum, val) => sum + val, 0) / customerValues.length;
    const stdDev = Math.sqrt(customerValues.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / customerValues.length);

    // Define thresholds based on standard deviation
    const highThreshold = mean + (stdDev * 0.5);
    const lowThreshold = mean - (stdDev * 0.5);

    const peak = hourlyValues.filter(h => h.customers >= highThreshold);
    const offPeak = hourlyValues.filter(h => h.customers <= lowThreshold);
    const moderate = hourlyValues.filter(h => h.customers > lowThreshold && h.customers < highThreshold);

    return {
      peak: peak.map(h => ({ ...h, intensity: this.calculatePeakIntensity(h.customers, mean, stdDev) })),
      moderate: moderate.map(h => ({ ...h, intensity: 'moderate' })),
      offPeak: offPeak.map(h => ({ ...h, intensity: this.calculatePeakIntensity(h.customers, mean, stdDev) })),
      statistics: {
        mean: Math.round(mean * 100) / 100,
        standardDeviation: Math.round(stdDev * 100) / 100,
        highThreshold: Math.round(highThreshold * 100) / 100,
        lowThreshold: Math.round(lowThreshold * 100) / 100
      },
      analysis: this.generateHourlyPeakAnalysis(peak, moderate, offPeak)
    };
  }

  /**
   * Analyze daily peaks with enhanced criteria
   */
  analyzeDailyPeaks(dailyPatterns) {
    const dailyValues = Object.entries(dailyPatterns)
      .map(([day, pattern]) => ({
        day: parseInt(day),
        name: pattern.name,
        customers: pattern.avgCustomers,
        sales: pattern.avgSales,
        dataPoints: pattern.dataPoints
      }))
      .filter(d => d.dataPoints > 0)
      .sort((a, b) => b.customers - a.customers);

    if (dailyValues.length === 0) {
      return { peak: [], moderate: [], offPeak: [], analysis: 'No data available' };
    }

    // For days, use quartile-based classification
    const customerValues = dailyValues.map(d => d.customers).sort((a, b) => a - b);
    const q1Index = Math.floor(customerValues.length * 0.25);
    const q3Index = Math.floor(customerValues.length * 0.75);
    const q1 = customerValues[q1Index];
    const q3 = customerValues[q3Index];

    const peak = dailyValues.filter(d => d.customers >= q3);
    const offPeak = dailyValues.filter(d => d.customers <= q1);
    const moderate = dailyValues.filter(d => d.customers > q1 && d.customers < q3);

    return {
      peak: peak.map(d => ({ ...d, intensity: 'high' })),
      moderate: moderate.map(d => ({ ...d, intensity: 'moderate' })),
      offPeak: offPeak.map(d => ({ ...d, intensity: 'low' })),
      statistics: {
        q1: Math.round(q1 * 100) / 100,
        q3: Math.round(q3 * 100) / 100,
        median: Math.round(customerValues[Math.floor(customerValues.length / 2)] * 100) / 100
      },
      analysis: this.generateDailyPeakAnalysis(peak, moderate, offPeak)
    };
  }

  /**
   * Analyze weekly peaks and patterns
   */
  analyzeWeeklyPeaks(data) {
    const weeklyData = {};
    
    data.forEach(row => {
      const date = new Date(row.date);
      const weekKey = this.getWeekKey(date);
      
      if (!weeklyData[weekKey]) {
        weeklyData[weekKey] = { 
          customers: 0, 
          sales: 0, 
          count: 0, 
          week: weekKey,
          dates: []
        };
      }
      
      weeklyData[weekKey].customers += row.customer_count || 0;
      weeklyData[weekKey].sales += row.sales_volume || 0;
      weeklyData[weekKey].count++;
      weeklyData[weekKey].dates.push(row.date);
    });

    const weeklyValues = Object.values(weeklyData)
      .map(week => ({
        week: week.week,
        avgCustomers: week.count > 0 ? week.customers / week.count : 0,
        avgSales: week.count > 0 ? week.sales / week.count : 0,
        totalCustomers: week.customers,
        totalSales: week.sales,
        dataPoints: week.count,
        dateRange: {
          start: Math.min(...week.dates.map(d => new Date(d))),
          end: Math.max(...week.dates.map(d => new Date(d)))
        }
      }))
      .filter(w => w.dataPoints > 0)
      .sort((a, b) => b.avgCustomers - a.avgCustomers);

    if (weeklyValues.length === 0) {
      return { peak: [], moderate: [], offPeak: [], analysis: 'No weekly data available' };
    }

    // Classify weeks into peak/moderate/off-peak
    const topThird = Math.ceil(weeklyValues.length / 3);
    const peak = weeklyValues.slice(0, topThird);
    const offPeak = weeklyValues.slice(-topThird);
    const moderate = weeklyValues.slice(topThird, -topThird);

    return {
      peak: peak.map(w => ({ ...w, intensity: 'high' })),
      moderate: moderate.map(w => ({ ...w, intensity: 'moderate' })),
      offPeak: offPeak.map(w => ({ ...w, intensity: 'low' })),
      analysis: this.generateWeeklyPeakAnalysis(peak, moderate, offPeak),
      trends: this.analyzeWeeklyTrends(weeklyValues)
    };
  }

  /**
   * Calculate peak intensity based on statistical position
   */
  calculatePeakIntensity(value, mean, stdDev) {
    const zScore = stdDev > 0 ? (value - mean) / stdDev : 0;
    
    if (zScore > 1.5) return 'very_high';
    if (zScore > 0.5) return 'high';
    if (zScore < -1.5) return 'very_low';
    if (zScore < -0.5) return 'low';
    return 'moderate';
  }

  /**
   * Generate hourly peak analysis
   */
  generateHourlyPeakAnalysis(peak, moderate, offPeak) {
    const analysis = [];
    
    if (peak.length > 0) {
      const peakHours = peak.map(h => `${h.hour}:00`).join(', ');
      analysis.push(`Peak hours: ${peakHours} (${peak.length} hours)`);
    }
    
    if (offPeak.length > 0) {
      const offPeakHours = offPeak.map(h => `${h.hour}:00`).join(', ');
      analysis.push(`Off-peak hours: ${offPeakHours} (${offPeak.length} hours)`);
    }
    
    // Identify continuous peak periods
    const continuousPeaks = this.findContinuousPeriods(peak.map(h => h.hour));
    if (continuousPeaks.length > 0) {
      analysis.push(`Continuous peak periods: ${continuousPeaks.map(p => `${p.start}:00-${p.end}:00`).join(', ')}`);
    }
    
    return analysis.join('. ');
  }

  /**
   * Generate daily peak analysis
   */
  generateDailyPeakAnalysis(peak, moderate, offPeak) {
    const analysis = [];
    
    if (peak.length > 0) {
      const peakDays = peak.map(d => d.name).join(', ');
      analysis.push(`Peak days: ${peakDays}`);
    }
    
    if (offPeak.length > 0) {
      const offPeakDays = offPeak.map(d => d.name).join(', ');
      analysis.push(`Off-peak days: ${offPeakDays}`);
    }
    
    // Weekend vs weekday analysis
    const weekendPeaks = peak.filter(d => d.day === 0 || d.day === 6);
    const weekdayPeaks = peak.filter(d => d.day > 0 && d.day < 6);
    
    if (weekendPeaks.length > weekdayPeaks.length) {
      analysis.push('Weekend-heavy demand pattern');
    } else if (weekdayPeaks.length > weekendPeaks.length) {
      analysis.push('Weekday-heavy demand pattern');
    } else {
      analysis.push('Balanced weekend/weekday demand');
    }
    
    return analysis.join('. ');
  }

  /**
   * Generate weekly peak analysis
   */
  generateWeeklyPeakAnalysis(peak, moderate, offPeak) {
    const analysis = [];
    
    if (peak.length > 0) {
      analysis.push(`${peak.length} high-demand weeks identified`);
    }
    
    if (offPeak.length > 0) {
      analysis.push(`${offPeak.length} low-demand weeks identified`);
    }
    
    return analysis.join('. ');
  }

  /**
   * Analyze weekly trends
   */
  analyzeWeeklyTrends(weeklyValues) {
    if (weeklyValues.length < 4) {
      return { trend: 'insufficient_data', message: 'Need at least 4 weeks for trend analysis' };
    }
    
    const customerValues = weeklyValues.map(w => w.avgCustomers);
    const trendAnalysis = this.calculateLinearTrend(customerValues);
    
    let trendDirection = 'stable';
    if (trendAnalysis.slope > 0.1) trendDirection = 'increasing';
    else if (trendAnalysis.slope < -0.1) trendDirection = 'decreasing';
    
    return {
      trend: trendDirection,
      slope: Math.round(trendAnalysis.slope * 100) / 100,
      r2: Math.round(trendAnalysis.r2 * 100) / 100,
      confidence: trendAnalysis.r2 > 0.5 ? 'high' : trendAnalysis.r2 > 0.2 ? 'medium' : 'low',
      message: this.interpretWeeklyTrend(trendDirection, trendAnalysis.r2)
    };
  }

  /**
   * Find continuous periods from hour array
   */
  findContinuousPeriods(hours) {
    if (hours.length === 0) return [];
    
    const sortedHours = [...hours].sort((a, b) => a - b);
    const periods = [];
    let currentPeriod = { start: sortedHours[0], end: sortedHours[0] };
    
    for (let i = 1; i < sortedHours.length; i++) {
      if (sortedHours[i] === currentPeriod.end + 1) {
        currentPeriod.end = sortedHours[i];
      } else {
        if (currentPeriod.end > currentPeriod.start) {
          periods.push({ ...currentPeriod });
        }
        currentPeriod = { start: sortedHours[i], end: sortedHours[i] };
      }
    }
    
    if (currentPeriod.end > currentPeriod.start) {
      periods.push(currentPeriod);
    }
    
    return periods;
  }

  /**
   * Interpret weekly trend
   */
  interpretWeeklyTrend(direction, r2) {
    const confidence = r2 > 0.5 ? 'strong' : r2 > 0.2 ? 'moderate' : 'weak';
    
    switch (direction) {
      case 'increasing':
        return `${confidence} upward trend in weekly demand`;
      case 'decreasing':
        return `${confidence} downward trend in weekly demand`;
      default:
        return `${confidence} stable weekly demand pattern`;
    }
  }

  /**
   * Generate recommendations based on peak period analysis
   */
  generatePeakPeriodRecommendations(hourlyAnalysis, dailyAnalysis) {
    const recommendations = [];
    
    // Hourly recommendations
    if (hourlyAnalysis.peak.length > 0) {
      const peakHours = hourlyAnalysis.peak.map(h => `${h.hour}:00`).join(', ');
      recommendations.push({
        type: 'staffing',
        category: 'hourly',
        message: `Increase staffing during peak hours: ${peakHours}`,
        priority: 'high',
        impact: 'customer_satisfaction'
      });
    }
    
    if (hourlyAnalysis.offPeak.length > 0) {
      const offPeakHours = hourlyAnalysis.offPeak.map(h => `${h.hour}:00`).join(', ');
      recommendations.push({
        type: 'cost_optimization',
        category: 'hourly',
        message: `Consider reduced staffing during off-peak hours: ${offPeakHours}`,
        priority: 'medium',
        impact: 'labor_cost'
      });
    }
    
    // Daily recommendations
    if (dailyAnalysis.peak.length > 0) {
      const peakDays = dailyAnalysis.peak.map(d => d.name).join(', ');
      recommendations.push({
        type: 'staffing',
        category: 'daily',
        message: `Plan for higher staffing on peak days: ${peakDays}`,
        priority: 'high',
        impact: 'customer_satisfaction'
      });
    }
    
    if (dailyAnalysis.offPeak.length > 0) {
      const offPeakDays = dailyAnalysis.offPeak.map(d => d.name).join(', ');
      recommendations.push({
        type: 'cost_optimization',
        category: 'daily',
        message: `Optimize staffing levels on quieter days: ${offPeakDays}`,
        priority: 'medium',
        impact: 'labor_cost'
      });
    }
    
    return recommendations;
  }

  /**
   * Calculate trends over time
   */
  calculateTrends(data) {
    if (data.length < 2) {
      return { customerTrend: 0, salesTrend: 0, confidence: 'low' };
    }

    // Group by date and calculate daily totals
    const dailyTotals = {};
    data.forEach(row => {
      if (!dailyTotals[row.date]) {
        dailyTotals[row.date] = { customers: 0, sales: 0 };
      }
      dailyTotals[row.date].customers += row.customer_count || 0;
      dailyTotals[row.date].sales += row.sales_volume || 0;
    });

    const dates = Object.keys(dailyTotals).sort();
    const customerValues = dates.map(date => dailyTotals[date].customers);
    const salesValues = dates.map(date => dailyTotals[date].sales);

    // Simple linear regression for trend calculation
    const customerTrend = this.calculateLinearTrend(customerValues);
    const salesTrend = this.calculateLinearTrend(salesValues);

    return {
      customerTrend: customerTrend.slope,
      salesTrend: salesTrend.slope,
      customerR2: customerTrend.r2,
      salesR2: salesTrend.r2,
      confidence: this.getTrendConfidence(customerTrend.r2, salesTrend.r2),
      period: `${dates[0]} to ${dates[dates.length - 1]}`
    };
  }

  /**
   * Analyze correlations between different factors
   */
  analyzeCorrelations(data) {
    const correlations = {};

    // Customer count vs Sales volume correlation
    const customerSalesCorr = this.calculateCorrelation(
      data.map(d => d.customer_count || 0),
      data.map(d => d.sales_volume || 0)
    );

    correlations.customerSales = {
      coefficient: customerSalesCorr,
      strength: this.getCorrelationStrength(customerSalesCorr),
      description: 'Correlation between customer count and sales volume'
    };

    // Weather impact analysis (if weather data available)
    const weatherData = data.filter(d => d.weather_condition);
    if (weatherData.length > 0) {
      correlations.weather = this.analyzeWeatherImpact(weatherData);
    }

    return correlations;
  }

  // ===========================
  // Seasonal Trend Detection
  // ===========================

  /**
   * Detect seasonal trends in historical data
   * @param {Array} data - Historical demand data
   * @returns {Object} Seasonal trend analysis
   */
  detectSeasonalTrends(data) {
    if (!data || data.length === 0) {
      return this.getEmptySeasonalAnalysis();
    }

    const seasonalAnalysis = {
      monthlyTrends: this.analyzeMonthlyTrends(data),
      quarterlyTrends: this.analyzeQuarterlyTrends(data),
      yearlyTrends: this.analyzeYearlyTrends(data),
      holidayImpact: this.analyzeHolidayImpact(data),
      seasonalFactors: this.calculateSeasonalFactors(data),
      cyclicalPatterns: this.detectCyclicalPatterns(data)
    };

    return seasonalAnalysis;
  }

  /**
   * Analyze monthly demand trends
   */
  analyzeMonthlyTrends(data) {
    const monthlyData = {};
    
    // Initialize all months
    for (let month = 1; month <= 12; month++) {
      monthlyData[month] = { customers: [], sales: [], count: 0 };
    }

    // Group data by month
    data.forEach(row => {
      const date = new Date(row.date);
      const month = date.getMonth() + 1; // JavaScript months are 0-indexed
      
      if (monthlyData[month]) {
        monthlyData[month].customers.push(row.customer_count || 0);
        monthlyData[month].sales.push(row.sales_volume || 0);
        monthlyData[month].count++;
      }
    });

    // Calculate averages and trends for each month
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    const monthlyTrends = {};
    Object.keys(monthlyData).forEach(month => {
      const monthData = monthlyData[month];
      const monthIndex = parseInt(month) - 1;
      
      monthlyTrends[month] = {
        name: monthNames[monthIndex],
        avgCustomers: monthData.count > 0 ? monthData.customers.reduce((a, b) => a + b, 0) / monthData.count : 0,
        avgSales: monthData.count > 0 ? monthData.sales.reduce((a, b) => a + b, 0) / monthData.count : 0,
        dataPoints: monthData.count,
        customerVariance: this.calculateVariance(monthData.customers),
        salesVariance: this.calculateVariance(monthData.sales)
      };
    });

    return monthlyTrends;
  }

  /**
   * Analyze quarterly demand trends
   */
  analyzeQuarterlyTrends(data) {
    const quarterlyData = {
      1: { customers: [], sales: [], count: 0, months: ['Jan', 'Feb', 'Mar'] },
      2: { customers: [], sales: [], count: 0, months: ['Apr', 'May', 'Jun'] },
      3: { customers: [], sales: [], count: 0, months: ['Jul', 'Aug', 'Sep'] },
      4: { customers: [], sales: [], count: 0, months: ['Oct', 'Nov', 'Dec'] }
    };

    // Group data by quarter
    data.forEach(row => {
      const date = new Date(row.date);
      const month = date.getMonth() + 1;
      const quarter = Math.ceil(month / 3);
      
      if (quarterlyData[quarter]) {
        quarterlyData[quarter].customers.push(row.customer_count || 0);
        quarterlyData[quarter].sales.push(row.sales_volume || 0);
        quarterlyData[quarter].count++;
      }
    });

    // Calculate quarterly averages
    const quarterlyTrends = {};
    Object.keys(quarterlyData).forEach(quarter => {
      const qData = quarterlyData[quarter];
      quarterlyTrends[quarter] = {
        name: `Q${quarter}`,
        months: qData.months,
        avgCustomers: qData.count > 0 ? qData.customers.reduce((a, b) => a + b, 0) / qData.count : 0,
        avgSales: qData.count > 0 ? qData.sales.reduce((a, b) => a + b, 0) / qData.count : 0,
        dataPoints: qData.count,
        customerVariance: this.calculateVariance(qData.customers),
        salesVariance: this.calculateVariance(qData.sales)
      };
    });

    return quarterlyTrends;
  }

  /**
   * Analyze yearly trends (if multi-year data available)
   */
  analyzeYearlyTrends(data) {
    const yearlyData = {};
    
    // Group data by year
    data.forEach(row => {
      const date = new Date(row.date);
      const year = date.getFullYear();
      
      if (!yearlyData[year]) {
        yearlyData[year] = { customers: [], sales: [], count: 0 };
      }
      
      yearlyData[year].customers.push(row.customer_count || 0);
      yearlyData[year].sales.push(row.sales_volume || 0);
      yearlyData[year].count++;
    });

    // Calculate yearly averages and growth rates
    const years = Object.keys(yearlyData).sort();
    const yearlyTrends = {};
    
    years.forEach((year, index) => {
      const yData = yearlyData[year];
      const avgCustomers = yData.count > 0 ? yData.customers.reduce((a, b) => a + b, 0) / yData.count : 0;
      const avgSales = yData.count > 0 ? yData.sales.reduce((a, b) => a + b, 0) / yData.count : 0;
      
      let customerGrowth = 0;
      let salesGrowth = 0;
      
      // Calculate year-over-year growth if previous year exists
      if (index > 0) {
        const prevYear = years[index - 1];
        const prevYearData = yearlyTrends[prevYear];
        if (prevYearData) {
          customerGrowth = prevYearData.avgCustomers > 0 ? 
            ((avgCustomers - prevYearData.avgCustomers) / prevYearData.avgCustomers) * 100 : 0;
          salesGrowth = prevYearData.avgSales > 0 ? 
            ((avgSales - prevYearData.avgSales) / prevYearData.avgSales) * 100 : 0;
        }
      }
      
      yearlyTrends[year] = {
        year: parseInt(year),
        avgCustomers,
        avgSales,
        dataPoints: yData.count,
        customerGrowth,
        salesGrowth,
        customerVariance: this.calculateVariance(yData.customers),
        salesVariance: this.calculateVariance(yData.sales)
      };
    });

    return yearlyTrends;
  }

  /**
   * Analyze holiday impact on demand
   */
  analyzeHolidayImpact(data) {
    const holidayData = data.filter(row => row.is_holiday);
    const regularData = data.filter(row => !row.is_holiday);
    
    if (holidayData.length === 0) {
      return {
        hasHolidayData: false,
        message: 'No holiday data available for analysis'
      };
    }

    const holidayAvg = {
      customers: holidayData.reduce((sum, row) => sum + (row.customer_count || 0), 0) / holidayData.length,
      sales: holidayData.reduce((sum, row) => sum + (row.sales_volume || 0), 0) / holidayData.length
    };

    const regularAvg = {
      customers: regularData.length > 0 ? regularData.reduce((sum, row) => sum + (row.customer_count || 0), 0) / regularData.length : 0,
      sales: regularData.length > 0 ? regularData.reduce((sum, row) => sum + (row.sales_volume || 0), 0) / regularData.length : 0
    };

    return {
      hasHolidayData: true,
      holidayAverage: holidayAvg,
      regularAverage: regularAvg,
      impact: {
        customerIncrease: regularAvg.customers > 0 ? ((holidayAvg.customers - regularAvg.customers) / regularAvg.customers) * 100 : 0,
        salesIncrease: regularAvg.sales > 0 ? ((holidayAvg.sales - regularAvg.sales) / regularAvg.sales) * 100 : 0
      },
      holidayDataPoints: holidayData.length,
      regularDataPoints: regularData.length
    };
  }

  /**
   * Calculate seasonal adjustment factors
   */
  calculateSeasonalFactors(data) {
    const monthlyTrends = this.analyzeMonthlyTrends(data);
    const overallAvg = {
      customers: Object.values(monthlyTrends).reduce((sum, month) => sum + month.avgCustomers, 0) / 12,
      sales: Object.values(monthlyTrends).reduce((sum, month) => sum + month.avgSales, 0) / 12
    };

    const seasonalFactors = {};
    Object.keys(monthlyTrends).forEach(month => {
      const monthData = monthlyTrends[month];
      seasonalFactors[month] = {
        name: monthData.name,
        customerFactor: overallAvg.customers > 0 ? monthData.avgCustomers / overallAvg.customers : 1,
        salesFactor: overallAvg.sales > 0 ? monthData.avgSales / overallAvg.sales : 1,
        interpretation: this.interpretSeasonalFactor(monthData.avgCustomers / overallAvg.customers)
      };
    });

    return {
      factors: seasonalFactors,
      overallAverage: overallAvg,
      peakMonth: this.findPeakMonth(monthlyTrends),
      lowMonth: this.findLowMonth(monthlyTrends)
    };
  }

  /**
   * Detect cyclical patterns in demand
   */
  detectCyclicalPatterns(data) {
    // Group data by week of year to detect cyclical patterns
    const weeklyData = {};
    
    data.forEach(row => {
      const date = new Date(row.date);
      const weekOfYear = this.getWeekOfYear(date);
      
      if (!weeklyData[weekOfYear]) {
        weeklyData[weekOfYear] = { customers: [], sales: [], count: 0 };
      }
      
      weeklyData[weekOfYear].customers.push(row.customer_count || 0);
      weeklyData[weekOfYear].sales.push(row.sales_volume || 0);
      weeklyData[weekOfYear].count++;
    });

    // Calculate weekly averages
    const weeklyAverages = {};
    Object.keys(weeklyData).forEach(week => {
      const wData = weeklyData[week];
      weeklyAverages[week] = {
        week: parseInt(week),
        avgCustomers: wData.count > 0 ? wData.customers.reduce((a, b) => a + b, 0) / wData.count : 0,
        avgSales: wData.count > 0 ? wData.sales.reduce((a, b) => a + b, 0) / wData.count : 0,
        dataPoints: wData.count
      };
    });

    // Detect cycles using autocorrelation
    const customerValues = Object.values(weeklyAverages).map(w => w.avgCustomers);
    const cycles = this.detectCycles(customerValues);

    return {
      weeklyAverages,
      detectedCycles: cycles,
      cyclicalStrength: this.calculateCyclicalStrength(customerValues),
      recommendations: this.generateCyclicalRecommendations(cycles)
    };
  }

  // ===========================
  // Seasonal Trend Detection API
  // ===========================

  /**
   * Detect seasonal trends in demand data for a specific department
   * @param {number} departmentId - Department to analyze
   * @param {number} monthsBack - Number of months to analyze (default: 12)
   * @returns {Promise<Object>} Seasonal analysis results
   */
  async detectSeasonalTrendsForDepartment(departmentId, monthsBack = 12) {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setMonth(endDate.getMonth() - monthsBack);

    const query = `
      SELECT 
        date,
        customer_count,
        sales_volume,
        strftime('%m', date) as month,
        strftime('%Y', date) as year,
        strftime('%w', date) as day_of_week,
        is_holiday
      FROM demand_data 
      WHERE department_id = ? 
        AND date >= ? 
        AND date <= ?
      ORDER BY date
    `;

    return new Promise((resolve, reject) => {
      this.db.all(query, [departmentId, startDate.toISOString().split('T')[0], endDate.toISOString().split('T')[0]], (err, rows) => {
        if (err) {
          reject(err);
          return;
        }

        const seasonalAnalysis = this.analyzeSeasonalPatterns(rows);
        resolve(seasonalAnalysis);
      });
    });
  }

  /**
   * Analyze seasonal patterns from raw data
   * @param {Array} data - Raw demand data
   * @returns {Object} Seasonal pattern analysis
   */
  analyzeSeasonalPatterns(data) {
    if (!data || data.length === 0) {
      return this.getEmptySeasonalAnalysis();
    }

    return {
      monthlyTrends: this.analyzeMonthlyTrends(data),
      quarterlyTrends: this.analyzeQuarterlyTrends(data),
      yearlyTrends: this.analyzeYearlyTrends(data),
      holidayImpact: this.analyzeHolidayImpact(data),
      seasonalFactors: this.calculateSeasonalFactors(data),
      cyclicalPatterns: this.detectCyclicalPatterns(data),
      seasonalRecommendations: this.generateSeasonalRecommendations(data)
    };
  }

  /**
   * Generate seasonal-based recommendations
   * @param {Array} data - Historical demand data
   * @returns {Array} Array of seasonal recommendations
   */
  generateSeasonalRecommendations(data) {
    const recommendations = [];
    const monthlyTrends = this.analyzeMonthlyTrends(data);
    const quarterlyTrends = this.analyzeQuarterlyTrends(data);
    const holidayImpact = this.analyzeHolidayImpact(data);

    // Monthly recommendations
    const monthlyValues = Object.values(monthlyTrends);
    const avgCustomers = monthlyValues.reduce((sum, month) => sum + month.avgCustomers, 0) / monthlyValues.length;
    
    monthlyValues.forEach(month => {
      const variance = (month.avgCustomers - avgCustomers) / avgCustomers;
      
      if (variance > 0.2) {
        recommendations.push({
          type: 'seasonal_staffing',
          category: 'monthly',
          period: month.name,
          message: `Increase staffing by ${Math.round(variance * 100)}% during ${month.name} (peak season)`,
          priority: 'high',
          impact: 'customer_satisfaction',
          adjustment: variance
        });
      } else if (variance < -0.2) {
        recommendations.push({
          type: 'cost_optimization',
          category: 'monthly',
          period: month.name,
          message: `Consider reducing staffing by ${Math.round(Math.abs(variance) * 100)}% during ${month.name} (low season)`,
          priority: 'medium',
          impact: 'labor_cost',
          adjustment: variance
        });
      }
    });

    // Quarterly recommendations
    const quarterlyValues = Object.values(quarterlyTrends);
    const avgQuarterlyCustomers = quarterlyValues.reduce((sum, quarter) => sum + quarter.avgCustomers, 0) / quarterlyValues.length;
    
    quarterlyValues.forEach(quarter => {
      const variance = (quarter.avgCustomers - avgQuarterlyCustomers) / avgQuarterlyCustomers;
      
      if (Math.abs(variance) > 0.15) {
        recommendations.push({
          type: 'seasonal_planning',
          category: 'quarterly',
          period: quarter.name,
          message: `Plan for ${variance > 0 ? 'increased' : 'decreased'} demand during ${quarter.name} (${quarter.months.join(', ')})`,
          priority: 'medium',
          impact: 'strategic_planning',
          adjustment: variance
        });
      }
    });

    // Holiday recommendations
    if (holidayImpact.hasHolidayData && holidayImpact.impact.customerIncrease > 10) {
      recommendations.push({
        type: 'holiday_staffing',
        category: 'special_events',
        period: 'Holidays',
        message: `Increase staffing by ${Math.round(holidayImpact.impact.customerIncrease)}% during holidays`,
        priority: 'high',
        impact: 'customer_satisfaction',
        adjustment: holidayImpact.impact.customerIncrease / 100
      });
    }

    return recommendations;
  }

  /**
   * Get empty seasonal analysis structure
   * @returns {Object} Empty seasonal analysis
   */
  getEmptySeasonalAnalysis() {
    return {
      monthlyTrends: {},
      quarterlyTrends: {},
      yearlyTrends: {},
      holidayImpact: { hasHolidayData: false, message: 'No data available' },
      seasonalFactors: { factors: {}, overallAverage: { customers: 0, sales: 0 } },
      cyclicalPatterns: { detectedCycles: [], cyclicalStrength: 'none' },
      seasonalRecommendations: [],
      message: 'Insufficient data for seasonal analysis'
    };
  }



  /**
   * Calculate seasonal factors for different time periods
   */
  calculateSeasonalFactors(periodData, periodType) {
    const periods = Object.values(periodData);
    if (periods.length === 0) return {};

    // Calculate overall average
    const totalCustomers = periods.reduce((sum, p) => sum + p.customers, 0);
    const totalCount = periods.reduce((sum, p) => sum + p.count, 0);
    const overallAvg = totalCount > 0 ? totalCustomers / totalCount : 0;

    // Calculate seasonal factors
    const factors = {};
    periods.forEach(period => {
      const periodAvg = period.count > 0 ? period.customers / period.count : 0;
      const factor = overallAvg > 0 ? periodAvg / overallAvg : 1;
      
      const key = periodType === 'month' ? period.month : 
                  periodType === 'quarter' ? period.quarter : period.year;
      
      factors[key] = {
        factor: factor,
        avgCustomers: periodAvg,
        avgSales: period.count > 0 ? period.sales / period.count : 0,
        dataPoints: period.count
      };
    });

    return factors;
  }

  /**
   * Calculate year-over-year growth rates
   */
  calculateYearOverYearGrowth(yearlyData) {
    const years = Object.keys(yearlyData).sort();
    const growth = {};

    for (let i = 1; i < years.length; i++) {
      const currentYear = years[i];
      const previousYear = years[i - 1];
      
      const currentAvg = yearlyData[currentYear].customers / yearlyData[currentYear].count;
      const previousAvg = yearlyData[previousYear].customers / yearlyData[previousYear].count;
      
      const growthRate = previousAvg > 0 ? ((currentAvg - previousAvg) / previousAvg) * 100 : 0;
      
      growth[currentYear] = {
        growthRate: growthRate,
        currentAvg: currentAvg,
        previousAvg: previousAvg
      };
    }

    return growth;
  }

  /**
   * Calculate overall seasonality strength
   */
  calculateSeasonalityStrength(monthlyData) {
    const months = Object.values(monthlyData);
    if (months.length < 12) return { strength: 'insufficient_data', score: 0 };

    const monthlyAverages = months.map(m => m.count > 0 ? m.customers / m.count : 0);
    const overallMean = monthlyAverages.reduce((a, b) => a + b, 0) / monthlyAverages.length;
    
    // Calculate coefficient of variation
    const variance = monthlyAverages.reduce((sum, avg) => sum + Math.pow(avg - overallMean, 2), 0) / monthlyAverages.length;
    const stdDev = Math.sqrt(variance);
    const coefficientOfVariation = overallMean > 0 ? stdDev / overallMean : 0;

    let strength = 'low';
    if (coefficientOfVariation > 0.3) strength = 'high';
    else if (coefficientOfVariation > 0.15) strength = 'medium';

    return {
      strength: strength,
      score: coefficientOfVariation,
      standardDeviation: stdDev,
      mean: overallMean
    };
  }

  /**
   * Identify peak seasons
   */
  identifyPeakSeasons(monthlyData) {
    const months = Object.values(monthlyData);
    if (months.length === 0) return { peak: [], low: [] };

    const monthlyAverages = months.map(m => ({
      month: m.month,
      avg: m.count > 0 ? m.customers / m.count : 0
    }));

    monthlyAverages.sort((a, b) => b.avg - a.avg);
    
    const peakThreshold = Math.ceil(monthlyAverages.length * 0.25);
    const lowThreshold = Math.floor(monthlyAverages.length * 0.75);

    const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];

    return {
      peak: monthlyAverages.slice(0, peakThreshold).map(m => ({
        month: m.month,
        name: monthNames[m.month],
        avgCustomers: m.avg
      })),
      low: monthlyAverages.slice(lowThreshold).map(m => ({
        month: m.month,
        name: monthNames[m.month],
        avgCustomers: m.avg
      }))
    };
  }

  /**
   * Generate seasonal recommendations
   */
  generateSeasonalRecommendations(monthlyData) {
    const peakSeasons = this.identifyPeakSeasons(monthlyData);
    const recommendations = [];

    if (peakSeasons.peak.length > 0) {
      recommendations.push({
        type: 'staffing',
        priority: 'high',
        message: `Increase staffing during peak months: ${peakSeasons.peak.map(p => p.name).join(', ')}`
      });
    }

    if (peakSeasons.low.length > 0) {
      recommendations.push({
        type: 'cost_optimization',
        priority: 'medium',
        message: `Consider reduced hours or staff during low months: ${peakSeasons.low.map(p => p.name).join(', ')}`
      });
    }

    return recommendations;
  }

  // ===========================
  // Weather and Event Correlation
  // ===========================

  /**
   * Analyze correlation between weather/events and demand
   * @param {number} departmentId - Department to analyze
   * @param {number} daysBack - Number of days to analyze
   * @returns {Promise<Object>} Correlation analysis results
   */
  async analyzeWeatherEventCorrelation(departmentId, daysBack = 90) {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - daysBack);

    const query = `
      SELECT 
        date,
        customer_count,
        sales_volume,
        weather_condition,
        is_holiday,
        strftime('%w', date) as day_of_week
      FROM demand_data 
      WHERE department_id = ? 
        AND date >= ? 
        AND date <= ?
        AND (weather_condition IS NOT NULL OR is_holiday = 1)
      ORDER BY date
    `;

    return new Promise((resolve, reject) => {
      this.db.all(query, [departmentId, startDate.toISOString().split('T')[0], endDate.toISOString().split('T')[0]], (err, rows) => {
        if (err) {
          reject(err);
          return;
        }

        const correlationAnalysis = this.processWeatherEventCorrelation(rows);
        resolve(correlationAnalysis);
      });
    });
  }

  /**
   * Process weather and event correlation data
   */
  processWeatherEventCorrelation(data) {
    if (!data || data.length === 0) {
      return { weather: {}, holidays: {}, recommendations: [] };
    }

    const weatherImpact = this.analyzeWeatherImpact(data);
    const holidayImpact = this.analyzeHolidayImpact(data);
    const recommendations = this.generateWeatherEventRecommendations(weatherImpact, holidayImpact);

    return {
      weather: weatherImpact,
      holidays: holidayImpact,
      recommendations: recommendations,
      dataPoints: data.length
    };
  }

  /**
   * Analyze holiday impact on demand
   */
  analyzeHolidayImpact(data) {
    const holidayData = data.filter(row => row.is_holiday);
    const regularData = data.filter(row => !row.is_holiday);

    if (holidayData.length === 0 || regularData.length === 0) {
      return { impact: 'insufficient_data', factor: 1 };
    }

    const holidayAvg = holidayData.reduce((sum, row) => sum + (row.customer_count || 0), 0) / holidayData.length;
    const regularAvg = regularData.reduce((sum, row) => sum + (row.customer_count || 0), 0) / regularData.length;

    const impactFactor = regularAvg > 0 ? holidayAvg / regularAvg : 1;
    
    let impactLevel = 'neutral';
    if (impactFactor > 1.2) impactLevel = 'positive';
    else if (impactFactor < 0.8) impactLevel = 'negative';

    return {
      impact: impactLevel,
      factor: impactFactor,
      holidayAvg: holidayAvg,
      regularAvg: regularAvg,
      holidayDataPoints: holidayData.length,
      regularDataPoints: regularData.length
    };
  }

  /**
   * Generate recommendations based on weather and event analysis
   */
  generateWeatherEventRecommendations(weatherImpact, holidayImpact) {
    const recommendations = [];

    // Weather recommendations
    Object.entries(weatherImpact).forEach(([condition, impact]) => {
      if (impact.avgCustomers && impact.dataPoints > 5) {
        if (impact.avgCustomers > impact.avgCustomers * 1.2) {
          recommendations.push({
            type: 'weather',
            condition: condition,
            priority: 'medium',
            message: `${condition.charAt(0).toUpperCase() + condition.slice(1)} weather typically increases customer traffic by ${Math.round((impact.avgCustomers / impact.avgCustomers - 1) * 100)}%`
          });
        }
      }
    });

    // Holiday recommendations
    if (holidayImpact.impact === 'positive') {
      recommendations.push({
        type: 'holiday',
        priority: 'high',
        message: `Holidays increase customer traffic by ${Math.round((holidayImpact.factor - 1) * 100)}%. Consider additional staffing.`
      });
    } else if (holidayImpact.impact === 'negative') {
      recommendations.push({
        type: 'holiday',
        priority: 'medium',
        message: `Holidays decrease customer traffic by ${Math.round((1 - holidayImpact.factor) * 100)}%. Consider reduced staffing.`
      });
    }

    return recommendations;
  }

  // ===========================
  // Demand Prediction Accuracy Tracking
  // ===========================

  /**
   * Track and analyze prediction accuracy
   * @param {number} departmentId - Department to analyze
   * @param {number} daysBack - Number of days to analyze
   * @returns {Promise<Object>} Accuracy analysis results
   */
  async trackPredictionAccuracy(departmentId, daysBack = 30) {
    // This would typically compare predictions made in the past with actual results
    // For now, we'll simulate this by comparing different forecasting methods
    
    try {
      const analysis = await this.analyzeHistoricalDemand(departmentId, daysBack);
      const accuracyMetrics = this.calculateAccuracyMetrics(analysis);
      
      return {
        accuracy: accuracyMetrics,
        recommendations: this.generateAccuracyRecommendations(accuracyMetrics),
        lastUpdated: new Date().toISOString()
      };
    } catch (error) {
      throw new Error(`Accuracy tracking failed: ${error.message}`);
    }
  }

  /**
   * Calculate various accuracy metrics
   */
  calculateAccuracyMetrics(analysis) {
    // Simulate accuracy by comparing different prediction methods
    const dataPoints = analysis.totalDataPoints;
    
    // Base accuracy on data quality and quantity
    let baseAccuracy = 0.6; // 60% base accuracy
    
    if (dataPoints > 100) baseAccuracy += 0.15;
    else if (dataPoints > 50) baseAccuracy += 0.1;
    
    if (analysis.trends.confidence === 'high') baseAccuracy += 0.15;
    else if (analysis.trends.confidence === 'medium') baseAccuracy += 0.1;

    // Add some randomness to simulate real-world variance
    const variance = (Math.random() - 0.5) * 0.1;
    const finalAccuracy = Math.max(0.4, Math.min(0.95, baseAccuracy + variance));

    return {
      overallAccuracy: finalAccuracy,
      hourlyAccuracy: finalAccuracy * 0.9, // Hourly predictions are typically less accurate
      dailyAccuracy: finalAccuracy * 1.05,  // Daily predictions are more accurate
      weeklyAccuracy: finalAccuracy * 1.1,  // Weekly predictions are most accurate
      dataQualityScore: this.calculateDataQualityScore(analysis),
      confidenceLevel: analysis.trends.confidence,
      lastCalculated: new Date().toISOString()
    };
  }

  /**
   * Calculate data quality score
   */
  calculateDataQualityScore(analysis) {
    let score = 0;
    
    // Data quantity (40% of score)
    const dataPoints = analysis.totalDataPoints;
    if (dataPoints > 200) score += 40;
    else if (dataPoints > 100) score += 30;
    else if (dataPoints > 50) score += 20;
    else score += 10;
    
    // Data consistency (30% of score)
    if (analysis.trends.confidence === 'high') score += 30;
    else if (analysis.trends.confidence === 'medium') score += 20;
    else score += 10;
    
    // Pattern clarity (30% of score)
    const peakHours = analysis.peaks.peakHours.length;
    if (peakHours > 0) score += 30;
    else score += 15;
    
    return Math.min(100, score);
  }

  /**
   * Generate recommendations for improving accuracy
   */
  generateAccuracyRecommendations(accuracyMetrics) {
    const recommendations = [];
    
    if (accuracyMetrics.overallAccuracy < 0.7) {
      recommendations.push({
        type: 'data_collection',
        priority: 'high',
        message: 'Collect more historical data to improve prediction accuracy. Aim for at least 90 days of data.'
      });
    }
    
    if (accuracyMetrics.dataQualityScore < 70) {
      recommendations.push({
        type: 'data_quality',
        priority: 'high',
        message: 'Improve data quality by ensuring consistent data entry and reducing missing values.'
      });
    }
    
    if (accuracyMetrics.hourlyAccuracy < 0.6) {
      recommendations.push({
        type: 'granularity',
        priority: 'medium',
        message: 'Consider using daily or weekly predictions instead of hourly for better accuracy.'
      });
    }
    
    return recommendations;
  }

  getEmptySeasonalAnalysis() {
    return {
      monthly: {},
      quarterly: {},
      yearly: {},
      seasonalityStrength: { strength: 'insufficient_data', score: 0 },
      peakSeasons: { peak: [], low: [] },
      recommendations: []
    };
  }

  // ===========================
  // Forecasting Functions
  // ===========================

  /**
   * Forecast demand for a specific date and hour
   * @param {number} departmentId - Department ID
   * @param {string} targetDate - Target date (YYYY-MM-DD)
   * @param {number} targetHour - Target hour (0-23)
   * @returns {Promise<Object>} Forecast results
   */
  async forecastDemand(departmentId, targetDate, targetHour) {
    try {
      const analysis = await this.analyzeHistoricalDemand(departmentId);
      const targetDay = new Date(targetDate).getDay();

      let basePredictions = {
        customers: this.predictCustomers(analysis, targetDay, targetHour),
        sales: this.predictSales(analysis, targetDay, targetHour)
      };

      // Apply seasonal adjustments
      const seasonallyAdjusted = this.applySeasonalAdjustments(basePredictions, targetDate, analysis.seasonalTrends);

      const forecast = {
        date: targetDate,
        hour: targetHour,
        day: targetDay,
        predictions: {
          customers: seasonallyAdjusted.customers,
          sales: seasonallyAdjusted.sales,
          staffingNeed: 0 // Will be calculated based on customers
        },
        basePredictions: basePredictions,
        seasonalAdjustment: seasonallyAdjusted.adjustmentFactor,
        confidence: this.calculateForecastConfidence(analysis),
        factors: this.getInfluencingFactors(analysis, targetDay, targetHour)
      };

      // Calculate staffing need based on predicted customers
      forecast.predictions.staffingNeed = this.calculateStaffingNeed(
        forecast.predictions.customers,
        analysis.averages.avgCustomersPerHour
      );

      return forecast;
    } catch (error) {
      throw new Error(`Forecast failed: ${error.message}`);
    }
  }

  /**
   * Apply seasonal adjustments to base predictions
   * @param {Object} basePredictions - Base customer and sales predictions
   * @param {string} targetDate - Target date for forecast
   * @param {Object} seasonalTrends - Seasonal trend analysis
   * @returns {Object} Seasonally adjusted predictions
   */
  applySeasonalAdjustments(basePredictions, targetDate, seasonalTrends) {
    const date = new Date(targetDate);
    const month = date.getMonth() + 1;
    
    // Get seasonal factors for the target month
    const seasonalFactors = seasonalTrends.seasonalFactors.factors[month];
    
    if (!seasonalFactors) {
      return {
        customers: basePredictions.customers,
        sales: basePredictions.sales,
        adjustmentFactor: 1.0
      };
    }

    // Apply seasonal adjustment
    const adjustedCustomers = Math.round(basePredictions.customers * seasonalFactors.customerFactor);
    const adjustedSales = Math.round(basePredictions.sales * seasonalFactors.salesFactor * 100) / 100;

    return {
      customers: Math.max(0, adjustedCustomers),
      sales: Math.max(0, adjustedSales),
      adjustmentFactor: seasonalFactors.customerFactor
    };
  }

  /**
   * Predict customer count for specific day/hour
   */
  predictCustomers(analysis, dayOfWeek, hour) {
    const hourlyPattern = analysis.patterns.hourly[hour];
    const dailyPattern = analysis.patterns.daily[dayOfWeek];
    
    if (!hourlyPattern || !dailyPattern) {
      return analysis.averages.avgCustomersPerHour;
    }

    // Weighted average of hourly and daily patterns
    const hourlyWeight = 0.6;
    const dailyWeight = 0.4;
    
    const prediction = (hourlyPattern.avgCustomers * hourlyWeight) + 
                      (dailyPattern.avgCustomers * dailyWeight);

    return Math.max(0, Math.round(prediction));
  }

  /**
   * Predict sales volume for specific day/hour
   */
  predictSales(analysis, dayOfWeek, hour) {
    const hourlyPattern = analysis.patterns.hourly[hour];
    const dailyPattern = analysis.patterns.daily[dayOfWeek];
    
    if (!hourlyPattern || !dailyPattern) {
      return analysis.averages.avgSalesPerHour;
    }

    // Weighted average of hourly and daily patterns
    const hourlyWeight = 0.6;
    const dailyWeight = 0.4;
    
    const prediction = (hourlyPattern.avgSales * hourlyWeight) + 
                      (dailyPattern.avgSales * dailyWeight);

    return Math.max(0, Math.round(prediction * 100) / 100);
  }

  /**
   * Calculate staffing need based on predicted demand
   */
  calculateStaffingNeed(predictedCustomers, avgCustomersPerHour) {
    if (avgCustomersPerHour === 0) return 1;
    
    // Base staffing calculation: 1 staff per X customers (configurable)
    const customersPerStaff = 15; // This could be department-specific
    const baseStaffing = Math.ceil(predictedCustomers / customersPerStaff);
    
    // Minimum staffing level
    const minStaffing = 1;
    
    return Math.max(minStaffing, baseStaffing);
  }

  /**
   * Advanced demand forecasting using multiple methods
   * @param {number} departmentId - Department ID
   * @param {string} startDate - Start date for forecast period
   * @param {number} days - Number of days to forecast
   * @returns {Promise<Object>} Extended forecast results
   */
  async forecastDemandPeriod(departmentId, startDate, days = 7) {
    try {
      const analysis = await this.analyzeHistoricalDemand(departmentId);
      const forecasts = [];
      
      for (let day = 0; day < days; day++) {
        const targetDate = new Date(startDate);
        targetDate.setDate(targetDate.getDate() + day);
        const dateStr = targetDate.toISOString().split('T')[0];
        
        const dailyForecast = {
          date: dateStr,
          dayOfWeek: targetDate.getDay(),
          hourlyForecasts: []
        };
        
        // Generate hourly forecasts for the day
        for (let hour = 0; hour < 24; hour++) {
          const hourlyForecast = await this.forecastDemand(departmentId, dateStr, hour);
          dailyForecast.hourlyForecasts.push(hourlyForecast);
        }
        
        // Calculate daily totals
        dailyForecast.dailyTotals = this.calculateDailyTotals(dailyForecast.hourlyForecasts);
        forecasts.push(dailyForecast);
      }
      
      return {
        period: { start: startDate, days: days },
        forecasts: forecasts,
        summary: this.generateForecastSummary(forecasts),
        recommendations: this.generateStaffingRecommendations(forecasts)
      };
    } catch (error) {
      throw new Error(`Period forecast failed: ${error.message}`);
    }
  }

  /**
   * Calculate daily totals from hourly forecasts
   */
  calculateDailyTotals(hourlyForecasts) {
    return {
      totalCustomers: hourlyForecasts.reduce((sum, h) => sum + h.predictions.customers, 0),
      totalSales: hourlyForecasts.reduce((sum, h) => sum + h.predictions.sales, 0),
      peakHour: this.findPeakHour(hourlyForecasts),
      averageStaffingNeed: Math.round(hourlyForecasts.reduce((sum, h) => sum + h.predictions.staffingNeed, 0) / hourlyForecasts.length),
      maxStaffingNeed: Math.max(...hourlyForecasts.map(h => h.predictions.staffingNeed))
    };
  }

  /**
   * Find peak hour from hourly forecasts
   */
  findPeakHour(hourlyForecasts) {
    let peakHour = null;
    let maxCustomers = 0;
    
    hourlyForecasts.forEach(forecast => {
      if (forecast.predictions.customers > maxCustomers) {
        maxCustomers = forecast.predictions.customers;
        peakHour = {
          hour: forecast.hour,
          customers: forecast.predictions.customers,
          staffingNeed: forecast.predictions.staffingNeed
        };
      }
    });
    
    return peakHour;
  }

  /**
   * Generate forecast summary
   */
  generateForecastSummary(forecasts) {
    const totalCustomers = forecasts.reduce((sum, day) => sum + day.dailyTotals.totalCustomers, 0);
    const totalSales = forecasts.reduce((sum, day) => sum + day.dailyTotals.totalSales, 0);
    const avgDailyCustomers = totalCustomers / forecasts.length;
    const avgDailySales = totalSales / forecasts.length;
    
    // Find busiest day
    const busiestDay = forecasts.reduce((max, day) => 
      day.dailyTotals.totalCustomers > max.dailyTotals.totalCustomers ? day : max
    );
    
    // Find quietest day
    const quietestDay = forecasts.reduce((min, day) => 
      day.dailyTotals.totalCustomers < min.dailyTotals.totalCustomers ? day : min
    );
    
    return {
      totalCustomers,
      totalSales,
      avgDailyCustomers: Math.round(avgDailyCustomers),
      avgDailySales: Math.round(avgDailySales * 100) / 100,
      busiestDay: {
        date: busiestDay.date,
        customers: busiestDay.dailyTotals.totalCustomers,
        peakHour: busiestDay.dailyTotals.peakHour
      },
      quietestDay: {
        date: quietestDay.date,
        customers: quietestDay.dailyTotals.totalCustomers,
        peakHour: quietestDay.dailyTotals.peakHour
      }
    };
  }

  /**
   * Generate staffing recommendations based on forecasts
   */
  generateStaffingRecommendations(forecasts) {
    const recommendations = [];
    
    forecasts.forEach(dayForecast => {
      const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayForecast.dayOfWeek];
      
      // Check for high demand periods
      const peakStaffing = dayForecast.dailyTotals.maxStaffingNeed;
      if (peakStaffing > 3) {
        recommendations.push({
          type: 'high_demand',
          date: dayForecast.date,
          day: dayName,
          message: `High demand expected on ${dayName} (${dayForecast.date}). Peak staffing need: ${peakStaffing} employees at ${dayForecast.dailyTotals.peakHour.hour}:00`,
          priority: 'high',
          suggestedStaffing: peakStaffing
        });
      }
      
      // Check for low demand periods
      const avgStaffing = dayForecast.dailyTotals.averageStaffingNeed;
      if (avgStaffing < 2) {
        recommendations.push({
          type: 'low_demand',
          date: dayForecast.date,
          day: dayName,
          message: `Low demand expected on ${dayName} (${dayForecast.date}). Consider reduced staffing: ${avgStaffing} employees average`,
          priority: 'medium',
          suggestedStaffing: avgStaffing
        });
      }
      
      // Check for significant demand variations
      const demandVariation = peakStaffing - Math.min(...dayForecast.hourlyForecasts.map(h => h.predictions.staffingNeed));
      if (demandVariation > 2) {
        recommendations.push({
          type: 'variable_demand',
          date: dayForecast.date,
          day: dayName,
          message: `Variable demand on ${dayName} (${dayForecast.date}). Consider flexible scheduling with ${demandVariation} staff variation`,
          priority: 'medium',
          suggestedStaffing: `${Math.min(...dayForecast.hourlyForecasts.map(h => h.predictions.staffingNeed))}-${peakStaffing}`
        });
      }
    });
    
    return recommendations;
  }

  /**
   * Calculate forecast accuracy by comparing predictions with actual data
   * @param {Array} predictions - Previous predictions
   * @param {Array} actualData - Actual demand data
   * @returns {Object} Accuracy metrics
   */
  calculateForecastAccuracy(predictions, actualData) {
    if (!predictions || !actualData || predictions.length === 0 || actualData.length === 0) {
      return { accuracy: 0, error: 'Insufficient data for accuracy calculation' };
    }
    
    let totalError = 0;
    let totalActual = 0;
    let matchedPredictions = 0;
    
    predictions.forEach(prediction => {
      const actual = actualData.find(a => 
        a.date === prediction.date && a.hour === prediction.hour
      );
      
      if (actual) {
        const customerError = Math.abs(prediction.predictions.customers - (actual.customer_count || 0));
        const salesError = Math.abs(prediction.predictions.sales - (actual.sales_volume || 0));
        
        totalError += customerError;
        totalActual += actual.customer_count || 0;
        matchedPredictions++;
      }
    });
    
    if (matchedPredictions === 0) {
      return { accuracy: 0, error: 'No matching predictions found' };
    }
    
    const meanAbsoluteError = totalError / matchedPredictions;
    const meanActual = totalActual / matchedPredictions;
    const accuracy = meanActual > 0 ? Math.max(0, (1 - (meanAbsoluteError / meanActual)) * 100) : 0;
    
    return {
      accuracy: Math.round(accuracy * 100) / 100,
      meanAbsoluteError: Math.round(meanAbsoluteError * 100) / 100,
      matchedPredictions,
      totalPredictions: predictions.length,
      confidence: this.getAccuracyConfidence(accuracy)
    };
  }

  /**
   * Get confidence level based on accuracy
   */
  getAccuracyConfidence(accuracy) {
    if (accuracy > 80) return 'high';
    if (accuracy > 60) return 'medium';
    return 'low';
  }

  // ===========================
  // Utility Functions
  // ===========================

  getWeekKey(date) {
    const year = date.getFullYear();
    const week = this.getWeekNumber(date);
    return `${year}-W${week.toString().padStart(2, '0')}`;
  }

  getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  calculateLinearTrend(values) {
    const n = values.length;
    if (n < 2) return { slope: 0, r2: 0 };

    const x = Array.from({ length: n }, (_, i) => i);
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = values.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * values[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumYY = values.reduce((sum, yi) => sum + yi * yi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // Calculate R-squared
    const yMean = sumY / n;
    const ssRes = values.reduce((sum, yi, i) => {
      const predicted = slope * x[i] + intercept;
      return sum + Math.pow(yi - predicted, 2);
    }, 0);
    const ssTot = values.reduce((sum, yi) => sum + Math.pow(yi - yMean, 2), 0);
    const r2 = ssTot === 0 ? 1 : 1 - (ssRes / ssTot);

    return { slope, intercept, r2 };
  }

  calculateCorrelation(x, y) {
    if (x.length !== y.length || x.length === 0) return 0;

    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumYY = y.reduce((sum, yi) => sum + yi * yi, 0);

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumXX - sumX * sumX) * (n * sumYY - sumY * sumY));

    return denominator === 0 ? 0 : numerator / denominator;
  }

  getTrendConfidence(customerR2, salesR2) {
    const avgR2 = (customerR2 + salesR2) / 2;
    if (avgR2 > 0.7) return 'high';
    if (avgR2 > 0.4) return 'medium';
    return 'low';
  }

  getCorrelationStrength(coefficient) {
    const abs = Math.abs(coefficient);
    if (abs > 0.7) return 'strong';
    if (abs > 0.3) return 'moderate';
    return 'weak';
  }

  calculateForecastConfidence(analysis) {
    const dataPoints = analysis.totalDataPoints;
    const trendConfidence = analysis.trends.confidence;
    
    let confidence = 'low';
    if (dataPoints > 100 && trendConfidence === 'high') confidence = 'high';
    else if (dataPoints > 50 && trendConfidence !== 'low') confidence = 'medium';
    
    return confidence;
  }

  getInfluencingFactors(analysis, dayOfWeek, hour) {
    const factors = [];
    
    // Check if it's a peak period
    if (analysis.peaks.peakHours.includes(hour)) {
      factors.push('Peak hour - higher demand expected');
    }
    
    if (analysis.peaks.peakDays.some(d => d.day === dayOfWeek)) {
      factors.push('Peak day - higher demand expected');
    }
    
    // Check trends
    if (analysis.trends.customerTrend > 0) {
      factors.push('Positive customer trend detected');
    } else if (analysis.trends.customerTrend < 0) {
      factors.push('Negative customer trend detected');
    }
    
    return factors;
  }

  /**
   * Enhanced weather impact analysis with correlation metrics
   */
  analyzeWeatherImpact(weatherData) {
    if (!weatherData || weatherData.length === 0) {
      return { hasWeatherData: false, message: 'No weather data available' };
    }

    // Group by weather condition
    const weatherGroups = {};
    weatherData.forEach(row => {
      const condition = this.normalizeWeatherCondition(row.weather_condition);
      if (!weatherGroups[condition]) {
        weatherGroups[condition] = { customers: [], sales: [], hours: [], days: [] };
      }
      weatherGroups[condition].customers.push(row.customer_count || 0);
      weatherGroups[condition].sales.push(row.sales_volume || 0);
      weatherGroups[condition].hours.push(row.hour);
      weatherGroups[condition].days.push(new Date(row.date).getDay());
    });

    // Calculate detailed impact for each weather condition
    const weatherImpact = {};
    const allCustomers = weatherData.map(row => row.customer_count || 0);
    const allSales = weatherData.map(row => row.sales_volume || 0);
    const overallAvg = {
      customers: allCustomers.reduce((a, b) => a + b, 0) / allCustomers.length,
      sales: allSales.reduce((a, b) => a + b, 0) / allSales.length
    };

    Object.keys(weatherGroups).forEach(condition => {
      const group = weatherGroups[condition];
      const avgCustomers = group.customers.reduce((a, b) => a + b, 0) / group.customers.length;
      const avgSales = group.sales.reduce((a, b) => a + b, 0) / group.sales.length;
      
      weatherImpact[condition] = {
        avgCustomers: Math.round(avgCustomers * 100) / 100,
        avgSales: Math.round(avgSales * 100) / 100,
        dataPoints: group.customers.length,
        impactFactor: {
          customers: overallAvg.customers > 0 ? avgCustomers / overallAvg.customers : 1,
          sales: overallAvg.sales > 0 ? avgSales / overallAvg.sales : 1
        },
        variance: {
          customers: this.calculateVariance(group.customers),
          sales: this.calculateVariance(group.sales)
        },
        peakHours: this.findMostCommonHours(group.hours),
        peakDays: this.findMostCommonDays(group.days),
        interpretation: this.interpretWeatherImpact(avgCustomers, overallAvg.customers)
      };
    });

    return {
      hasWeatherData: true,
      conditions: weatherImpact,
      overallAverage: overallAvg,
      correlationStrength: this.calculateWeatherCorrelationStrength(weatherImpact),
      recommendations: this.generateWeatherRecommendations(weatherImpact)
    };
  }

  /**
   * Analyze special events impact on demand
   * @param {Array} data - Historical data with event information
   * @returns {Object} Event impact analysis
   */
  analyzeEventImpact(data) {
    const eventData = data.filter(row => row.special_event);
    const regularData = data.filter(row => !row.special_event);
    
    if (eventData.length === 0) {
      return {
        hasEventData: false,
        message: 'No special event data available for analysis'
      };
    }

    // Group events by type
    const eventGroups = {};
    eventData.forEach(row => {
      const eventType = this.normalizeEventType(row.special_event);
      if (!eventGroups[eventType]) {
        eventGroups[eventType] = { customers: [], sales: [], dates: [], hours: [] };
      }
      eventGroups[eventType].customers.push(row.customer_count || 0);
      eventGroups[eventType].sales.push(row.sales_volume || 0);
      eventGroups[eventType].dates.push(row.date);
      eventGroups[eventType].hours.push(row.hour);
    });

    const regularAvg = {
      customers: regularData.length > 0 ? regularData.reduce((sum, row) => sum + (row.customer_count || 0), 0) / regularData.length : 0,
      sales: regularData.length > 0 ? regularData.reduce((sum, row) => sum + (row.sales_volume || 0), 0) / regularData.length : 0
    };

    const eventImpact = {};
    Object.keys(eventGroups).forEach(eventType => {
      const group = eventGroups[eventType];
      const avgCustomers = group.customers.reduce((a, b) => a + b, 0) / group.customers.length;
      const avgSales = group.sales.reduce((a, b) => a + b, 0) / group.sales.length;
      
      eventImpact[eventType] = {
        avgCustomers: Math.round(avgCustomers * 100) / 100,
        avgSales: Math.round(avgSales * 100) / 100,
        dataPoints: group.customers.length,
        impact: {
          customerIncrease: regularAvg.customers > 0 ? ((avgCustomers - regularAvg.customers) / regularAvg.customers) * 100 : 0,
          salesIncrease: regularAvg.sales > 0 ? ((avgSales - regularAvg.sales) / regularAvg.sales) * 100 : 0
        },
        peakHours: this.findMostCommonHours(group.hours),
        frequency: this.calculateEventFrequency(group.dates),
        interpretation: this.interpretEventImpact(avgCustomers, regularAvg.customers)
      };
    });

    return {
      hasEventData: true,
      events: eventImpact,
      regularAverage: regularAvg,
      totalEventDays: eventData.length,
      recommendations: this.generateEventRecommendations(eventImpact)
    };
  }

  /**
   * Combined weather and event correlation analysis
   * @param {Array} data - Historical data with weather and event information
   * @returns {Object} Combined correlation analysis
   */
  analyzeWeatherEventCorrelation(data) {
    const weatherAnalysis = this.analyzeWeatherImpact(data.filter(row => row.weather_condition));
    const eventAnalysis = this.analyzeEventImpact(data);
    
    // Find interactions between weather and events
    const interactions = this.findWeatherEventInteractions(data);
    
    return {
      weather: weatherAnalysis,
      events: eventAnalysis,
      interactions: interactions,
      combinedRecommendations: this.generateCombinedRecommendations(weatherAnalysis, eventAnalysis, interactions)
    };
  }

  /**
   * Find interactions between weather conditions and special events
   */
  findWeatherEventInteractions(data) {
    const interactions = {};
    
    data.forEach(row => {
      if (row.weather_condition && row.special_event) {
        const weather = this.normalizeWeatherCondition(row.weather_condition);
        const event = this.normalizeEventType(row.special_event);
        const key = `${weather}_${event}`;
        
        if (!interactions[key]) {
          interactions[key] = {
            weather: weather,
            event: event,
            customers: [],
            sales: [],
            count: 0
          };
        }
        
        interactions[key].customers.push(row.customer_count || 0);
        interactions[key].sales.push(row.sales_volume || 0);
        interactions[key].count++;
      }
    });

    // Calculate interaction effects
    Object.keys(interactions).forEach(key => {
      const interaction = interactions[key];
      interaction.avgCustomers = interaction.customers.reduce((a, b) => a + b, 0) / interaction.customers.length;
      interaction.avgSales = interaction.sales.reduce((a, b) => a + b, 0) / interaction.sales.length;
      interaction.effect = this.calculateInteractionEffect(interaction, data);
    });

    return interactions;
  }

  /**
   * Calculate the combined effect of weather and events
   */
  calculateInteractionEffect(interaction, allData) {
    const overallAvg = {
      customers: allData.reduce((sum, row) => sum + (row.customer_count || 0), 0) / allData.length,
      sales: allData.reduce((sum, row) => sum + (row.sales_volume || 0), 0) / allData.length
    };

    return {
      customerMultiplier: overallAvg.customers > 0 ? interaction.avgCustomers / overallAvg.customers : 1,
      salesMultiplier: overallAvg.sales > 0 ? interaction.avgSales / overallAvg.sales : 1,
      significance: interaction.count > 5 ? 'high' : interaction.count > 2 ? 'medium' : 'low'
    };
  }

  // Utility functions for weather and event analysis

  /**
   * Normalize weather conditions to standard categories
   */
  normalizeWeatherCondition(condition) {
    if (!condition) return 'unknown';
    
    const normalized = condition.toLowerCase().trim();
    
    if (normalized.includes('rain') || normalized.includes('storm')) return 'rainy';
    if (normalized.includes('snow') || normalized.includes('blizzard')) return 'snowy';
    if (normalized.includes('sun') || normalized.includes('clear')) return 'sunny';
    if (normalized.includes('cloud') || normalized.includes('overcast')) return 'cloudy';
    if (normalized.includes('fog') || normalized.includes('mist')) return 'foggy';
    if (normalized.includes('wind')) return 'windy';
    
    return 'other';
  }

  /**
   * Normalize event types to standard categories
   */
  normalizeEventType(event) {
    if (!event) return 'unknown';
    
    const normalized = event.toLowerCase().trim();
    
    if (normalized.includes('holiday') || normalized.includes('christmas') || normalized.includes('thanksgiving')) return 'holiday';
    if (normalized.includes('sale') || normalized.includes('discount') || normalized.includes('promotion')) return 'sale';
    if (normalized.includes('concert') || normalized.includes('festival') || normalized.includes('show')) return 'entertainment';
    if (normalized.includes('sport') || normalized.includes('game') || normalized.includes('match')) return 'sports';
    if (normalized.includes('conference') || normalized.includes('meeting') || normalized.includes('convention')) return 'business';
    
    return 'other';
  }

  /**
   * Find most common hours from array
   */
  findMostCommonHours(hours) {
    const hourCounts = {};
    hours.forEach(hour => {
      hourCounts[hour] = (hourCounts[hour] || 0) + 1;
    });
    
    return Object.entries(hourCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 3)
      .map(([hour, count]) => ({ hour: parseInt(hour), count }));
  }

  /**
   * Find most common days from array
   */
  findMostCommonDays(days) {
    const dayCounts = {};
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    
    days.forEach(day => {
      dayCounts[day] = (dayCounts[day] || 0) + 1;
    });
    
    return Object.entries(dayCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 3)
      .map(([day, count]) => ({ day: parseInt(day), name: dayNames[day], count }));
  }

  /**
   * Calculate event frequency
   */
  calculateEventFrequency(dates) {
    const uniqueDates = [...new Set(dates)];
    const totalDays = uniqueDates.length;
    
    if (totalDays <= 1) return 'rare';
    if (totalDays <= 5) return 'occasional';
    if (totalDays <= 15) return 'regular';
    return 'frequent';
  }

  /**
   * Interpret weather impact
   */
  interpretWeatherImpact(avgCustomers, overallAvg) {
    const ratio = overallAvg > 0 ? avgCustomers / overallAvg : 1;
    
    if (ratio > 1.2) return 'positive_impact';
    if (ratio < 0.8) return 'negative_impact';
    return 'neutral_impact';
  }

  /**
   * Interpret event impact
   */
  interpretEventImpact(avgCustomers, regularAvg) {
    const ratio = regularAvg > 0 ? avgCustomers / regularAvg : 1;
    
    if (ratio > 1.5) return 'high_boost';
    if (ratio > 1.2) return 'moderate_boost';
    if (ratio < 0.8) return 'negative_impact';
    return 'minimal_impact';
  }

  /**
   * Calculate weather correlation strength
   */
  calculateWeatherCorrelationStrength(weatherImpact) {
    const impacts = Object.values(weatherImpact);
    if (impacts.length === 0) return 'none';
    
    const maxImpact = Math.max(...impacts.map(w => Math.abs(w.impactFactor.customers - 1)));
    
    if (maxImpact > 0.3) return 'strong';
    if (maxImpact > 0.15) return 'moderate';
    return 'weak';
  }

  /**
   * Generate weather-based recommendations
   */
  generateWeatherRecommendations(weatherImpact) {
    const recommendations = [];
    
    Object.entries(weatherImpact).forEach(([condition, impact]) => {
      if (impact.impactFactor.customers > 1.2) {
        recommendations.push({
          type: 'weather_boost',
          condition: condition,
          message: `${condition} weather increases demand by ${Math.round((impact.impactFactor.customers - 1) * 100)}%. Consider additional staffing.`,
          priority: 'medium',
          impact: 'customer_satisfaction'
        });
      } else if (impact.impactFactor.customers < 0.8) {
        recommendations.push({
          type: 'weather_reduction',
          condition: condition,
          message: `${condition} weather reduces demand by ${Math.round((1 - impact.impactFactor.customers) * 100)}%. Consider reduced staffing.`,
          priority: 'low',
          impact: 'labor_cost'
        });
      }
    });
    
    return recommendations;
  }

  /**
   * Generate event-based recommendations
   */
  generateEventRecommendations(eventImpact) {
    const recommendations = [];
    
    Object.entries(eventImpact).forEach(([eventType, impact]) => {
      if (impact.impact.customerIncrease > 20) {
        recommendations.push({
          type: 'event_preparation',
          event: eventType,
          message: `${eventType} events increase demand by ${Math.round(impact.impact.customerIncrease)}%. Plan for additional staffing.`,
          priority: 'high',
          impact: 'customer_satisfaction'
        });
      }
    });
    
    return recommendations;
  }

  /**
   * Generate combined weather and event recommendations
   */
  generateCombinedRecommendations(weatherAnalysis, eventAnalysis, interactions) {
    const recommendations = [];
    
    // Add weather recommendations
    if (weatherAnalysis.hasWeatherData) {
      recommendations.push(...weatherAnalysis.recommendations);
    }
    
    // Add event recommendations
    if (eventAnalysis.hasEventData) {
      recommendations.push(...eventAnalysis.recommendations);
    }
    
    // Add interaction recommendations
    Object.entries(interactions).forEach(([key, interaction]) => {
      if (interaction.effect.significance === 'high' && interaction.effect.customerMultiplier > 1.3) {
        recommendations.push({
          type: 'weather_event_interaction',
          combination: `${interaction.weather} + ${interaction.event}`,
          message: `Combination of ${interaction.weather} weather and ${interaction.event} events significantly increases demand. Plan accordingly.`,
          priority: 'high',
          impact: 'customer_satisfaction'
        });
      }
    });
    
    return recommendations;
  }

  /**
   * Apply seasonal adjustments to base predictions
   */
  applySeasonalAdjustments(basePredictions, targetDate, seasonalTrends) {
    const targetMonth = new Date(targetDate).getMonth() + 1;
    let adjustmentFactor = 1;

    // Apply monthly seasonal factor if available
    if (seasonalTrends && seasonalTrends.monthly && seasonalTrends.monthly[targetMonth]) {
      adjustmentFactor = seasonalTrends.monthly[targetMonth].factor;
    }

    return {
      customers: Math.max(0, Math.round(basePredictions.customers * adjustmentFactor)),
      sales: Math.max(0, Math.round(basePredictions.sales * adjustmentFactor * 100) / 100),
      adjustmentFactor: adjustmentFactor
    };
  }

  /**
   * Apply weather and event adjustments to predictions
   */
  applyWeatherEventAdjustments(predictions, weatherCondition, isHoliday, correlationData) {
    let weatherFactor = 1;
    let holidayFactor = 1;

    // Apply weather adjustment
    if (weatherCondition && correlationData.weather && correlationData.weather[weatherCondition.toLowerCase()]) {
      const weatherData = correlationData.weather[weatherCondition.toLowerCase()];
      const avgWeatherCustomers = Object.values(correlationData.weather)
        .reduce((sum, w) => sum + w.avgCustomers, 0) / Object.keys(correlationData.weather).length;
      
      weatherFactor = avgWeatherCustomers > 0 ? weatherData.avgCustomers / avgWeatherCustomers : 1;
    }

    // Apply holiday adjustment
    if (isHoliday && correlationData.holidays && correlationData.holidays.factor) {
      holidayFactor = correlationData.holidays.factor;
    }

    const totalFactor = weatherFactor * holidayFactor;

    return {
      customers: Math.max(0, Math.round(predictions.customers * totalFactor)),
      sales: Math.max(0, Math.round(predictions.sales * totalFactor * 100) / 100),
      weatherFactor: weatherFactor,
      holidayFactor: holidayFactor,
      totalFactor: totalFactor
    };
  }

  getEmptyAnalysis() {
    return {
      totalDataPoints: 0,
      dateRange: null,
      averages: { avgCustomersPerHour: 0, avgSalesPerHour: 0, avgSalesPerCustomer: 0 },
      patterns: { hourly: {}, daily: {}, weekly: [] },
      peaks: { peakHours: [], offPeakHours: [], peakDays: [], offPeakDays: [] },
      trends: { customerTrend: 0, salesTrend: 0, confidence: 'low' },
      correlations: {}
    };
  }

  getEmptySeasonalAnalysis() {
    return {
      monthlyTrends: {},
      quarterlyTrends: {},
      yearlyTrends: {},
      holidayImpact: { hasHolidayData: false },
      seasonalFactors: { factors: {}, overallAverage: { customers: 0, sales: 0 } },
      cyclicalPatterns: { weeklyAverages: {}, detectedCycles: [], cyclicalStrength: 'none' }
    };
  }

  /**
   * Calculate variance for a set of values
   */
  calculateVariance(values) {
    if (values.length === 0) return 0;
    
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    return squaredDiffs.reduce((sum, diff) => sum + diff, 0) / values.length;
  }

  /**
   * Get week of year for a date
   */
  getWeekOfYear(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  /**
   * Interpret seasonal factor values
   */
  interpretSeasonalFactor(factor) {
    if (factor > 1.2) return 'High Season';
    if (factor > 1.1) return 'Above Average';
    if (factor < 0.8) return 'Low Season';
    if (factor < 0.9) return 'Below Average';
    return 'Average';
  }

  /**
   * Find peak month from monthly trends
   */
  findPeakMonth(monthlyTrends) {
    let peakMonth = null;
    let maxCustomers = 0;
    
    Object.entries(monthlyTrends).forEach(([month, data]) => {
      if (data.avgCustomers > maxCustomers) {
        maxCustomers = data.avgCustomers;
        peakMonth = { month: parseInt(month), name: data.name, avgCustomers: data.avgCustomers };
      }
    });
    
    return peakMonth;
  }

  /**
   * Find lowest month from monthly trends
   */
  findLowMonth(monthlyTrends) {
    let lowMonth = null;
    let minCustomers = Infinity;
    
    Object.entries(monthlyTrends).forEach(([month, data]) => {
      if (data.avgCustomers < minCustomers && data.dataPoints > 0) {
        minCustomers = data.avgCustomers;
        lowMonth = { month: parseInt(month), name: data.name, avgCustomers: data.avgCustomers };
      }
    });
    
    return lowMonth;
  }

  /**
   * Detect cycles in time series data using autocorrelation
   */
  detectCycles(values) {
    if (values.length < 4) return [];
    
    const cycles = [];
    const maxLag = Math.min(Math.floor(values.length / 2), 26); // Max 26 weeks for seasonal cycles
    
    for (let lag = 2; lag <= maxLag; lag++) {
      const correlation = this.calculateAutocorrelation(values, lag);
      if (correlation > 0.3) { // Threshold for significant correlation
        cycles.push({
          period: lag,
          correlation: correlation,
          type: this.interpretCyclePeriod(lag),
          strength: this.getCorrelationStrength(correlation)
        });
      }
    }
    
    return cycles.sort((a, b) => b.correlation - a.correlation);
  }

  /**
   * Calculate autocorrelation for a given lag
   */
  calculateAutocorrelation(values, lag) {
    if (lag >= values.length) return 0;
    
    const n = values.length - lag;
    const x1 = values.slice(0, n);
    const x2 = values.slice(lag, lag + n);
    
    return this.calculateCorrelation(x1, x2);
  }

  /**
   * Interpret cycle period
   */
  interpretCyclePeriod(period) {
    if (period <= 4) return 'Monthly';
    if (period <= 13) return 'Quarterly';
    if (period <= 26) return 'Semi-Annual';
    return 'Annual';
  }

  /**
   * Calculate cyclical strength
   */
  calculateCyclicalStrength(values) {
    const cycles = this.detectCycles(values);
    if (cycles.length === 0) return 'none';
    
    const maxCorrelation = Math.max(...cycles.map(c => c.correlation));
    if (maxCorrelation > 0.7) return 'strong';
    if (maxCorrelation > 0.4) return 'moderate';
    return 'weak';
  }

  /**
   * Generate recommendations based on cyclical patterns
   */
  generateCyclicalRecommendations(cycles) {
    const recommendations = [];
    
    cycles.forEach(cycle => {
      if (cycle.correlation > 0.5) {
        recommendations.push({
          type: 'staffing',
          message: `Consider ${cycle.type.toLowerCase()} staffing adjustments based on ${cycle.period}-period cycle`,
          priority: cycle.strength === 'strong' ? 'high' : 'medium'
        });
      }
    });
    
    if (recommendations.length === 0) {
      recommendations.push({
        type: 'general',
        message: 'No significant cyclical patterns detected. Focus on daily and weekly patterns.',
        priority: 'low'
      });
    }
    
    return recommendations;
  }
}

module.exports = DemandAnalysisEngine;