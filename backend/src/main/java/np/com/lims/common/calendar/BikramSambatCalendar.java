package np.com.lims.common.calendar;

import java.time.LocalDate;

/**
 * Converts a Gregorian (AD) date to the Bikram Sambat (BS) calendar used throughout Nepal for
 * civil and tax purposes — required by IRD's CBMS e-billing API for {@code invoice_date}
 * (see {@code np.com.lims.ird.gateway.CbmsIrdGateway}).
 *
 * <p>Nepali month lengths are irregular and vary year to year with no closed-form formula, so
 * this is a lookup-table conversion, not an algorithmic one. The table and epoch below are
 * transcribed verbatim (not reconstructed from memory) from the reference Java implementation
 * at <a href="https://github.com/chaikovskiy99/bikram-sambat">github.com/chaikovskiy99/bikram-sambat</a>
 * ({@code java/lib/src/main/java/bikramsambat/BsCalendar.java} and
 * {@code test-data/daysInMonth.json}), which anchors BS 1970-01-01 to AD 1913-04-13. That
 * anchor is consistent with the well-known fact that the BS calendar runs roughly 56–57 years
 * ahead of AD, with New Year falling in mid-April.
 *
 * <p><b>Range</b>: BS 1970–2090 (AD ~1913–2034), which comfortably covers this system's
 * operating lifetime. A date outside that range throws rather than silently producing a wrong
 * result — a wrong date on a real tax filing is a legal problem, not a cosmetic one.
 */
public final class BikramSambatCalendar {

    private static final int BS_YEAR_ZERO = 1970;
    private static final LocalDate EPOCH = LocalDate.of(1913, 4, 13); // BS 1970-01-01

    /** [year - BS_YEAR_ZERO][month 0-11] = days in that BS month. */
    private static final int[][] DAYS_IN_MONTH = {
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1970
            {31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30}, // 1971
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 1972
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 1973
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1974
            {31, 31, 32, 32, 30, 31, 30, 29, 30, 29, 30, 30}, // 1975
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 1976
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 1977
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1978
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 1979
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 1980
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30}, // 1981
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1982
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 1983
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 1984
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30}, // 1985
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1986
            {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 1987
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 1988
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 1989
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1990
            {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 1991
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 1992
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 1993
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1994
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30}, // 1995
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 1996
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1997
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 1998
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 1999
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2000
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2001
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2002
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2003
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2004
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2005
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2006
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2007
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31}, // 2008
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2009
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2010
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2011
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30}, // 2012
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2013
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2014
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2015
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30}, // 2016
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2017
            {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2018
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2019
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 2020
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2021
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30}, // 2022
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2023
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 2024
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2025
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2026
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2027
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2028
            {31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30}, // 2029
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2030
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2031
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2032
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2033
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2034
            {30, 32, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31}, // 2035
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2036
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2037
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2038
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30}, // 2039
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2040
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2041
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2042
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30}, // 2043
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2044
            {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2045
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2046
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 2047
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2048
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30}, // 2049
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2050
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 2051
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2052
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30}, // 2053
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2054
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2055
            {31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30}, // 2056
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2057
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2058
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2059
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2060
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2061
            {30, 32, 31, 32, 31, 31, 29, 30, 29, 30, 29, 31}, // 2062
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2063
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2064
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2065
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31}, // 2066
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2067
            {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2068
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2069
            {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30}, // 2070
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2071
            {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30}, // 2072
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31}, // 2073
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 2074
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2075
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30}, // 2076
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31}, // 2077
            {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30}, // 2078
            {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30}, // 2079
            {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30}, // 2080
            {31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 30, 30}, // 2081
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30}, // 2082
            {31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30}, // 2083
            {31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30}, // 2084
            {31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30}, // 2085
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30}, // 2086
            {31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30}, // 2087
            {30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30}, // 2088
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30}, // 2089
            {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30}, // 2090
    };

    private static final int MIN_YEAR = BS_YEAR_ZERO;
    private static final int MAX_YEAR = BS_YEAR_ZERO + DAYS_IN_MONTH.length - 1;

    private BikramSambatCalendar() {
    }

    /**
     * Converts a Gregorian date to Bikram Sambat.
     *
     * @throws IllegalArgumentException if the date falls before the BS 1970 epoch (1913-04-13)
     *                                   or past the end of the lookup table (BS 2090 ≈ AD 2034);
     *                                   never silently returns a wrong result outside that range.
     */
    /**
     * The Nepal government fiscal year currently in effect for {@code instant}, in the
     * {@code "YYYY/YY"} form used throughout this codebase (invoice numbering, CBMS
     * {@code fiscal_year}, Anusuchi-5/6 reports) — e.g. {@code "2082/83"}. Computed live from the
     * BS calendar rather than relying on an admin to notice the year has turned over and update a
     * setting by hand (the gap that motivated this method): the fiscal year runs Shrawan 1 (BS
     * month 4) through the following Ashadh end (BS month 3) — before Shrawan, the fiscal year
     * that started the PREVIOUS Baisakh is still current.
     */
    public static String currentFiscalYear(java.time.Instant instant) {
        BsDate today = toBs(instant.atZone(java.time.ZoneId.of("Asia/Kathmandu")).toLocalDate());
        int startYear = today.month() >= 4 ? today.year() : today.year() - 1;
        return "%d/%02d".formatted(startYear, (startYear + 1) % 100);
    }

    public static BsDate toBs(LocalDate adDate) {
        if (adDate.isBefore(EPOCH)) {
            throw new IllegalArgumentException(
                    "Date " + adDate + " is before the supported BS epoch (" + EPOCH + " = BS 1970-01-01)");
        }
        long daysSinceEpoch = java.time.temporal.ChronoUnit.DAYS.between(EPOCH, adDate);
        int year = BS_YEAR_ZERO;
        long remaining = daysSinceEpoch;
        while (true) {
            int[] months = monthsFor(year);
            int yearTotal = 0;
            for (int len : months) {
                yearTotal += len;
            }
            if (remaining < yearTotal) {
                for (int m = 0; m < 12; m++) {
                    if (remaining < months[m]) {
                        return new BsDate(year, m + 1, (int) remaining + 1);
                    }
                    remaining -= months[m];
                }
                throw new IllegalStateException("unreachable");
            }
            remaining -= yearTotal;
            year++;
        }
    }

    /** Number of days in the given Bikram Sambat month (1..12). */
    public static int daysInMonth(int bsYear, int bsMonth) {
        if (bsMonth < 1 || bsMonth > 12) {
            throw new IllegalArgumentException("BS month must be 1-12, got " + bsMonth);
        }
        return monthsFor(bsYear)[bsMonth - 1];
    }

    /** Converts a Bikram Sambat date back to Gregorian (AD) using the same lookup table. */
    public static LocalDate toAd(int bsYear, int bsMonth, int bsDay) {
        int maxDay = daysInMonth(bsYear, bsMonth);
        if (bsDay < 1 || bsDay > maxDay) {
            throw new IllegalArgumentException(
                    "BS day " + bsDay + " out of range 1-" + maxDay + " for " + bsYear + "-" + bsMonth);
        }
        long days = 0;
        for (int y = BS_YEAR_ZERO; y < bsYear; y++) {
            for (int len : monthsFor(y)) {
                days += len;
            }
        }
        int[] months = monthsFor(bsYear);
        for (int m = 0; m < bsMonth - 1; m++) {
            days += months[m];
        }
        days += (bsDay - 1);
        return EPOCH.plusDays(days);
    }

    private static int[] monthsFor(int year) {
        if (year < MIN_YEAR || year > MAX_YEAR) {
            throw new IllegalArgumentException(
                    "BS year " + year + " is outside the supported range " + MIN_YEAR + "-" + MAX_YEAR);
        }
        return DAYS_IN_MONTH[year - BS_YEAR_ZERO];
    }
}
