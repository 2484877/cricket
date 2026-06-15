package com.fantasy.cricket.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;

@Document(collection = "contest_entries")
@CompoundIndex(name = "contest_user_idx", def = "{'contestId': 1, 'userId': 1}", unique = true)
@CompoundIndex(name = "contest_points_idx", def = "{'contestId': 1, 'points': -1}")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ContestEntry {

    @Id
    private String id;

    @Indexed
    private String contestId;

    @Indexed
    private String userId;

    private String teamId;

    @Builder.Default
    private double points = 0.0;

    /** Filled in only after the contest is settled. */
    private Integer finalRank;

    @Builder.Default
    private BigDecimal prizeRealMoney = BigDecimal.ZERO;

    @Builder.Default
    private long prizeGameCoins = 0L;

    @Builder.Default
    private boolean prizeCredited = false;

    private Instant joinedAt;
}
