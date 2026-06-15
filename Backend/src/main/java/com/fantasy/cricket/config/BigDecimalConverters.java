package com.fantasy.cricket.config;

import org.bson.types.Decimal128;
import org.springframework.core.convert.converter.Converter;
import org.springframework.data.convert.ReadingConverter;
import org.springframework.data.convert.WritingConverter;

import java.math.BigDecimal;

/**
 * MongoDB doesn't natively support {@link BigDecimal}. Without these converters,
 * Spring Data falls back to reflective inspection of BigDecimal's private fields
 * (intVal, scale, etc.), which fails on Java 17+ because the {@code java.math}
 * module no longer "opens" to unnamed modules.
 *
 * By registering explicit converters that round-trip BigDecimal as MongoDB's
 * native {@link Decimal128} (a 128-bit IEEE 754-2008 decimal), we:
 *   1. Sidestep the JPMS reflection problem entirely.
 *   2. Preserve full BigDecimal precision in the database (no float-related drift).
 *   3. Use the canonical "money" type that the Mongo BSON spec recommends.
 *
 * Both converters are registered in {@code MongoCustomConversions} inside
 * PrimaryMongoConfig and ScorecardMongoConfig.
 */
public class BigDecimalConverters {

    /** BigDecimal -> Decimal128 (when writing to Mongo). */
    @WritingConverter
    public static class BigDecimalToDecimal128 implements Converter<BigDecimal, Decimal128> {
        @Override
        public Decimal128 convert(BigDecimal source) {
            return source == null ? null : new Decimal128(source);
        }
    }

    /** Decimal128 -> BigDecimal (when reading from Mongo). */
    @ReadingConverter
    public static class Decimal128ToBigDecimal implements Converter<Decimal128, BigDecimal> {
        @Override
        public BigDecimal convert(Decimal128 source) {
            return source == null ? null : source.bigDecimalValue();
        }
    }

    private BigDecimalConverters() {} // not instantiable
}