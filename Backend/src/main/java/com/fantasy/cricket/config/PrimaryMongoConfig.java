package com.fantasy.cricket.config;

import com.mongodb.ConnectionString;
import com.mongodb.MongoClientSettings;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.SimpleMongoClientDatabaseFactory;
import org.springframework.data.mongodb.core.convert.DbRefResolver;
import org.springframework.data.mongodb.core.convert.DefaultDbRefResolver;
import org.springframework.data.mongodb.core.convert.MappingMongoConverter;
import org.springframework.data.mongodb.core.convert.MongoCustomConversions;
import org.springframework.data.mongodb.core.mapping.MongoMappingContext;
import org.springframework.data.mongodb.repository.config.EnableMongoRepositories;

/**
 * MongoDB configuration for the fantasy app. Single cluster — users,
 * matches, teams, contests, wallets, withdrawals.
 *
 * The explicit bean wiring exists so we can register the BigDecimal
 * converters needed under Java 17+ (Spring Data's default reflective
 * mapping fails on BigDecimal's now-private fields). It also ensures
 * auto-index-creation kicks in for our @Indexed fields.
 */
@Configuration
@EnableMongoRepositories(
        basePackages = "com.fantasy.cricket.repository",
        mongoTemplateRef = "mongoTemplate"
)
public class PrimaryMongoConfig {

    @Value("${spring.data.mongodb.uri}")
    private String primaryUri;

    /**
     * Database name comes from the URI path (e.g. mongodb+srv://.../fantasy_cricket).
     * If absent we fall back to "fantasy_cricket".
     */
    @Value("${spring.data.mongodb.database:fantasy_cricket}")
    private String primaryDatabase;

    @Bean(name = "primaryMongoClient")
    @Primary
    public MongoClient primaryMongoClient() {
        return MongoClients.create(MongoClientSettings.builder()
                .applyConnectionString(new ConnectionString(primaryUri))
                .build());
    }

    @Bean(name = "mongoDatabaseFactory")
    @Primary
    public MongoDatabaseFactory primaryMongoDbFactory(
            @org.springframework.beans.factory.annotation.Qualifier("primaryMongoClient") MongoClient client) {
        // Prefer the database carried in the URI if present; otherwise the configured fallback.
        ConnectionString cs = new ConnectionString(primaryUri);
        String db = cs.getDatabase() != null ? cs.getDatabase() : primaryDatabase;
        return new SimpleMongoClientDatabaseFactory(client, db);
    }

    @Bean(name = "mongoTemplate")
    @Primary
    public MongoTemplate primaryMongoTemplate(
            @org.springframework.beans.factory.annotation.Qualifier("mongoDatabaseFactory") MongoDatabaseFactory factory) {
        // Register BigDecimal <-> Decimal128 converters so Spring Data doesn't try
        // to reflect into BigDecimal's private fields (fails on Java 17+).
        MongoCustomConversions conversions = new MongoCustomConversions(java.util.List.of(
                new BigDecimalConverters.BigDecimalToDecimal128(),
                new BigDecimalConverters.Decimal128ToBigDecimal()
        ));

        MongoMappingContext mappingContext = new MongoMappingContext();
        // The mapping context must know which simple types to skip when introspecting.
        // Telling it about our custom conversions makes it treat BigDecimal as a leaf.
        mappingContext.setSimpleTypeHolder(conversions.getSimpleTypeHolder());
        mappingContext.setAutoIndexCreation(true);
        mappingContext.afterPropertiesSet();

        DbRefResolver dbRefResolver = new DefaultDbRefResolver(factory);
        MappingMongoConverter converter = new MappingMongoConverter(dbRefResolver, mappingContext);
        converter.setCustomConversions(conversions);
        converter.afterPropertiesSet();
        return new MongoTemplate(factory, converter);
    }
}
