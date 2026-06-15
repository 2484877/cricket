package com.scorecard.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

/**
 * One over in an innings. Holds the sequence of {@link Ball} events.
 *
 * Note that a single "over" can contain more than 6 entries because wides
 * and no-balls don't count as legal deliveries — the over runs until 6
 * LEGAL balls have been bowled. {@link #legalBalls} tracks that count.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Over {
    private int overNumber;                 // 1-indexed
    private String bowlerId;
    private String bowlerName;
    @Builder.Default
    private List<Ball> balls = new ArrayList<>();
    private int legalBalls;                 // 0..6
    private int runs;
    private int wickets;
    private boolean maiden;                 // computed when over completes (0 runs off bat & extras)
    private boolean closed;                 // becomes true when legalBalls == 6
}
