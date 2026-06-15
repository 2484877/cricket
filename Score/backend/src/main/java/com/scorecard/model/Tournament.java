package com.scorecard.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "tournaments")
public class Tournament {
    @Id
    private String id;

    private String name;              // "Indian Premier League 2026"
    private String shortName;         // "IPL 2026"
    private Instant startDate;
    private Instant endDate;
    private Instant createdAt;
}
