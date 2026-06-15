package com.fantasy.cricket.service;

import com.fantasy.cricket.model.Scorecard;
import org.springframework.stereotype.Component;

/**
 * Dream11-style fantasy points calculator — full official ruleset.
 *
 * Tables sourced from Dream11 FPS (T20 column used as default for IPL/T20
 * matches; format passed in via {@link Format}).
 *
 * Captain ×2 and Vice-captain ×1.5 multipliers are applied AFTER this
 * method returns, inside {@link ContestScoringService}.
 *
 * Key rules:
 *  - Starting XI appearance         : +4 pts
 *  - Every run                      : +1
 *  - Every boundary (4)             : +1 bonus
 *  - Every six                      : +2 bonus
 *  - Half-century (50+)             : +8  (T20/Other T20), +4 (ODI/Test)
 *  - Century (100+)                 : +16 (T20/Other T20), +8 (ODI/Test)
 *    Century replaces half-century bonus — no double-dipping
 *  - Duck (bat+out, eligible roles) : −2 (T20), −3 (ODI), −4 (Test)
 *  - Strike rate penalty (min 10 balls in T20):
 *      60–70 SR         : −2
 *      50–59.99 SR      : −4
 *      < 50 SR          : −6
 *    (Only applies when SR < 70; no penalty when SR ≥ 70)
 *  - Wicket (excl. run-out)         : +25
 *  - 3-wicket haul                  : +4 bonus
 *  - 4-wicket haul                  : +8 bonus
 *  - 5-wicket haul                  : +16 bonus (replaces 4wkt bonus)
 *  - Maiden over                    : +8 (T20), +4 (ODI)
 *  - Economy rate bonus/penalty (min 2 overs T20 / 5 overs ODI):
 *      T20:  ≤4 runs/over +6, 4.01–5 +4, 5.01–6 +2,
 *             9–10 −2, 10.01–11 −4, >11 −6
 *      ODI:  ≤2.5 +6, 2.51–3.49 +4, 3.5–4.5 +2,
 *             7–8 −2, 8.01–9 −4, >9 −6
 *  - Catch                          : +8
 *  - Stumping / direct run-out      : +12
 *  - Run-out (thrower/catcher)      : +6
 *  - No points from Super Over deliveries (enforced by caller).
 */
@Component
public class FantasyPointsCalculator {

    public enum Format { T20, ODI, TEST, T10, OTHER_T20, OTHER_ODI }

    /** Convenience overload — defaults to T20 (covers IPL and most leagues). */
    public double pointsFor(Scorecard.PlayerScore s) {
        return pointsFor(s, Format.T20);
    }

    public double pointsFor(Scorecard.PlayerScore s, Format fmt) {
        double pts = 0;

        // ── Appearance ───────────────────────────────────────────────────
        if (s.isPlayedMatch()) pts += 4;

        // ── Batting ──────────────────────────────────────────────────────
        int runs   = s.getRuns();
        int balls  = s.getBallsFaced();
        int fours  = s.getFours();
        int sixes  = s.getSixes();

        pts += runs;
        pts += fours;        // +1 boundary bonus
        pts += sixes * 2;    // +2 six bonus

        // Milestone — century replaces half-century (no double-dipping)
        if (runs >= 100) {
            pts += centuryBonus(fmt);
        } else if (runs >= 50) {
            pts += halfCenturyBonus(fmt);
        }

        // Duck penalty — batsman, wk, all-rounder dismissed for 0
        if (s.isOut() && runs == 0 && isDuckEligible(s.getRole())) {
            pts += duckPenalty(fmt);   // negative value
        }

        // Strike-rate penalty (T20 / Other T20 only, min 10 balls)
        if (isSRFormatApplicable(fmt) && balls >= 10) {
            double sr = (runs * 100.0) / balls;
            if      (sr < 50)  pts -= 6;
            else if (sr < 60)  pts -= 4;
            else if (sr < 70)  pts -= 2;
            // SR ≥ 70 : no penalty
        }

        // ── Bowling ──────────────────────────────────────────────────────
        int wickets   = s.getWicketsTaken();
        double overs  = s.getOversBowled();   // e.g. 4.3 = 4 overs 3 balls
        int runsCon   = s.getRunsConceded();
        int maidens   = s.getMaidens();

        pts += wickets * 25;

        // Wicket haul bonuses — 5wkt replaces 4wkt which replaces 3wkt
        if      (wickets >= 5) pts += 16;
        else if (wickets >= 4) pts += 8;
        else if (wickets >= 3) pts += 4;

        // Maiden
        if (fmt == Format.T20 || fmt == Format.OTHER_T20) {
            pts += maidens * 8;
        } else if (fmt == Format.ODI || fmt == Format.OTHER_ODI) {
            pts += maidens * 4;
        }
        // Test and T10: no maiden points

        // Economy rate bonus/penalty — only when enough overs bowled
        double minOversForEco = minOversForEconomy(fmt);
        if (minOversForEco > 0 && completedOvers(overs) >= minOversForEco) {
            double eco = runsCon / overs;
            pts += economyPoints(fmt, eco);
        }

        // ── Fielding ─────────────────────────────────────────────────────
        pts += s.getCatches()            * 8;
        pts += s.getStumpings()          * 12;
        pts += s.getDirectRunOuts()      * 12;   // direct run-out = stumping value
        pts += s.getThrowerCatcherRunOuts() * 6; // thrower/catcher in run-out

        return pts;
    }

    // ── Format-specific lookups ───────────────────────────────────────────

    private static int halfCenturyBonus(Format f) {
        return switch (f) {
            case T20, OTHER_T20 -> 8;
            case ODI, TEST, OTHER_ODI -> 4;
            case T10 -> 0; // T10 has no 50-run bonus in the table
        };
    }

    private static int centuryBonus(Format f) {
        return switch (f) {
            case T20, OTHER_T20 -> 16;
            case ODI, TEST, OTHER_ODI -> 8;
            case T10 -> 0;
        };
    }

    private static int duckPenalty(Format f) {
        return switch (f) {
            case T20, OTHER_T20, T10 -> -2;
            case ODI, OTHER_ODI      -> -3;
            case TEST                -> -4;
        };
    }

    private static boolean isDuckEligible(String role) {
        if (role == null) return false;
        return switch (role.toUpperCase()) {
            case "BATSMAN", "WICKET_KEEPER", "ALL_ROUNDER" -> true;
            default -> false;
        };
    }

    private static boolean isSRFormatApplicable(Format f) {
        return f == Format.T20 || f == Format.OTHER_T20;
    }

    private static double minOversForEconomy(Format f) {
        return switch (f) {
            case T20, OTHER_T20 -> 2.0;
            case ODI, OTHER_ODI -> 5.0;
            default             -> 0;   // no economy points for T10/Test
        };
    }

    private static double completedOvers(double overs) {
        int full = (int) overs;
        int extra = (int) Math.round((overs - full) * 10);
        return full + extra / 6.0;
    }

    private static double economyPoints(Format f, double eco) {
        if (f == Format.T20 || f == Format.OTHER_T20) {
            if      (eco <= 4.0)  return  6;
            else if (eco <= 5.0)  return  4;
            else if (eco <= 6.0)  return  2;
            else if (eco <= 9.0)  return  0;
            else if (eco <= 10.0) return -2;
            else if (eco <= 11.0) return -4;
            else                  return -6;
        } else if (f == Format.ODI || f == Format.OTHER_ODI) {
            if      (eco <= 2.5)  return  6;
            else if (eco <= 3.49) return  4;
            else if (eco <= 4.5)  return  2;
            else if (eco <= 7.0)  return  0;
            else if (eco <= 8.0)  return -2;
            else if (eco <= 9.0)  return -4;
            else                  return -6;
        }
        return 0;
    }
}