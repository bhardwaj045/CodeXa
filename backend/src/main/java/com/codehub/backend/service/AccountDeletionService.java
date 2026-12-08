package com.codehub.backend.service;

import com.codehub.backend.dto.AccountSecurityDto;
import com.codehub.backend.model.User;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;

@Service
@RequiredArgsConstructor
public class AccountDeletionService {

    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;

    @Transactional
    public void deleteAccount(User user, AccountSecurityDto.DeleteAccountRequest request) {
        if (request == null || !"DELETE".equals(request.getConfirmation())) {
            throw new IllegalArgumentException("Type DELETE to confirm permanent account removal.");
        }
        if (request.getCurrentPassword() == null
                || !passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("The current password is incorrect.");
        }
        jdbcTemplate.execute((ConnectionCallback<Void>) connection -> {
            TableRef userTable = findTable(connection, "users");
            if (userTable == null) throw new IllegalStateException("The users table could not be found.");
            List<String> primaryKeyColumns = primaryKeyColumns(connection, userTable);
            if (primaryKeyColumns.size() != 1) {
                throw new IllegalStateException("Account deletion requires a single-column user primary key.");
            }
            RowRef root = new RowRef(userTable, primaryKeyColumns, Collections.singletonList(user.getId()));
            Map<String, List<ForeignKey>> childrenByParent = foreignKeysByParent(connection);
            LinkedHashSet<RowRef> deletionOrder = new LinkedHashSet<>();
            collectRows(connection, root, childrenByParent, new HashSet<>(), new HashSet<>(), deletionOrder);
            for (RowRef row : deletionOrder) deleteRow(connection, row);
            return null;
        });
    }

    private void collectRows(
            Connection connection,
            RowRef row,
            Map<String, List<ForeignKey>> childrenByParent,
            Set<RowRef> visiting,
            Set<RowRef> visited,
            LinkedHashSet<RowRef> deletionOrder) throws SQLException {
        if (visited.contains(row)) return;
        if (!visiting.add(row)) {
            throw new IllegalStateException("A circular data relationship prevents safe account deletion.");
        }

        Map<String, Object> parentValues = new HashMap<>();
        for (int i = 0; i < row.primaryKeyColumns().size(); i++) {
            parentValues.put(normalize(row.primaryKeyColumns().get(i)), row.primaryKeyValues().get(i));
        }
        for (ForeignKey foreignKey : childrenByParent.getOrDefault(key(row.table()), List.of())) {
            List<Object> referencedValues = new ArrayList<>();
            for (String parentColumn : foreignKey.parentColumns()) {
                Object value = parentValues.get(normalize(parentColumn));
                if (value == null) {
                    throw new IllegalStateException(
                            "A database relationship to " + row.table().name() + " cannot be safely traversed.");
                }
                referencedValues.add(value);
            }
            for (RowRef child : findChildren(connection, foreignKey, referencedValues)) {
                collectRows(connection, child, childrenByParent, visiting, visited, deletionOrder);
            }
        }
        visiting.remove(row);
        visited.add(row);
        deletionOrder.add(row);
    }

    private Map<String, List<ForeignKey>> foreignKeysByParent(Connection connection) throws SQLException {
        DatabaseMetaData metadata = connection.getMetaData();
        String catalog = connection.getCatalog();
        String schema = connection.getSchema();
        Map<String, TableRef> tables = new HashMap<>();
        try (ResultSet result = metadata.getTables(catalog, schema, "%", new String[]{"TABLE"})) {
            while (result.next()) {
                TableRef table = new TableRef(result.getString("TABLE_CAT"), result.getString("TABLE_SCHEM"),
                        result.getString("TABLE_NAME"));
                tables.put(key(table), table);
            }
        }

        Map<String, Map<String, ForeignKeyBuilder>> grouped = new HashMap<>();
        for (TableRef child : tables.values()) {
            try (ResultSet keys = metadata.getImportedKeys(child.catalog(), child.schema(), child.name())) {
                while (keys.next()) {
                    TableRef parent = new TableRef(keys.getString("PKTABLE_CAT"), keys.getString("PKTABLE_SCHEM"),
                            keys.getString("PKTABLE_NAME"));
                    TableRef resolvedParent = tables.get(key(parent));
                    if (resolvedParent == null) continue;
                    String fkName = keys.getString("FK_NAME");
                    String groupKey = key(child) + "|" + (fkName == null
                            ? normalize(keys.getString("FKCOLUMN_NAME")) : fkName);
                    ForeignKeyBuilder builder = grouped.computeIfAbsent(key(resolvedParent), ignored -> new HashMap<>())
                            .computeIfAbsent(groupKey, ignored -> new ForeignKeyBuilder(child));
                    builder.add(keys.getShort("KEY_SEQ"), keys.getString("FKCOLUMN_NAME"),
                            keys.getString("PKCOLUMN_NAME"));
                }
            }
        }

        Map<String, List<ForeignKey>> result = new HashMap<>();
        grouped.forEach((parent, foreignKeys) -> result.put(parent,
                foreignKeys.values().stream().map(ForeignKeyBuilder::build).toList()));
        return result;
    }

    private List<RowRef> findChildren(Connection connection, ForeignKey foreignKey, List<Object> parentValues)
            throws SQLException {
        List<String> childPrimaryKey = primaryKeyColumns(connection, foreignKey.child());
        if (childPrimaryKey.isEmpty()) {
            throw new IllegalStateException("Cannot safely delete rows from " + foreignKey.child().name() + ".");
        }
        List<String> selectedColumns = new ArrayList<>();
        for (String column : childPrimaryKey) selectedColumns.add(quote(connection, column));
        List<String> predicates = new ArrayList<>();
        for (String column : foreignKey.childColumns()) predicates.add(quote(connection, column) + "=?");
        String select = "SELECT " + String.join(",", selectedColumns)
                + " FROM " + quote(connection, foreignKey.child().name())
                + " WHERE " + String.join(" AND ", predicates);
        List<RowRef> rows = new ArrayList<>();
        try (PreparedStatement statement = connection.prepareStatement(select)) {
            for (int i = 0; i < parentValues.size(); i++) statement.setObject(i + 1, parentValues.get(i));
            try (ResultSet result = statement.executeQuery()) {
                while (result.next()) {
                    List<Object> primaryKeyValues = new ArrayList<>();
                    for (int i = 0; i < childPrimaryKey.size(); i++) {
                        primaryKeyValues.add(result.getObject(i + 1));
                    }
                    rows.add(new RowRef(foreignKey.child(), childPrimaryKey, primaryKeyValues));
                }
            }
        }
        return rows;
    }

    private void deleteRow(Connection connection, RowRef row) throws SQLException {
        List<String> predicates = new ArrayList<>();
        for (String column : row.primaryKeyColumns()) predicates.add(quote(connection, column) + "=?");
        String where = String.join(" AND ", predicates);
        String sql = "DELETE FROM " + quote(connection, row.table().name()) + " WHERE " + where;
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < row.primaryKeyValues().size(); i++) {
                statement.setObject(i + 1, row.primaryKeyValues().get(i));
            }
            statement.executeUpdate();
        }
    }

    private List<String> primaryKeyColumns(Connection connection, TableRef table) throws SQLException {
        DatabaseMetaData metadata = connection.getMetaData();
        Map<Short, String> columns = new TreeMap<>();
        try (ResultSet result = metadata.getPrimaryKeys(table.catalog(), table.schema(), table.name())) {
            while (result.next()) {
                columns.put(result.getShort("KEY_SEQ"), result.getString("COLUMN_NAME"));
            }
        }
        return new ArrayList<>(columns.values());
    }

    private TableRef findTable(Connection connection, String name) throws SQLException {
        try (ResultSet result = connection.getMetaData().getTables(connection.getCatalog(), connection.getSchema(),
                "%", new String[]{"TABLE"})) {
            while (result.next()) {
                String tableName = result.getString("TABLE_NAME");
                if (name.equalsIgnoreCase(tableName)) {
                    return new TableRef(result.getString("TABLE_CAT"), result.getString("TABLE_SCHEM"), tableName);
                }
            }
        }
        return null;
    }

    private String quote(Connection connection, String identifier) throws SQLException {
        String quote = connection.getMetaData().getIdentifierQuoteString().trim();
        if (quote.isEmpty()) return identifier;
        return quote + identifier.replace(quote, quote + quote) + quote;
    }

    private String key(TableRef table) {
        return normalize(table.schema()) + "." + normalize(table.name());
    }

    private String normalize(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT);
    }

    private record TableRef(String catalog, String schema, String name) {}
    private record RowRef(TableRef table, List<String> primaryKeyColumns, List<Object> primaryKeyValues) {}
    private record ForeignKey(TableRef child, List<String> childColumns, List<String> parentColumns) {}

    private static class ForeignKeyBuilder {
        private final TableRef child;
        private final Map<Short, String> childColumns = new TreeMap<>();
        private final Map<Short, String> parentColumns = new TreeMap<>();

        private ForeignKeyBuilder(TableRef child) {
            this.child = child;
        }

        private void add(short sequence, String childColumn, String parentColumn) {
            childColumns.put(sequence, childColumn);
            parentColumns.put(sequence, parentColumn);
        }

        private ForeignKey build() {
            return new ForeignKey(child, new ArrayList<>(childColumns.values()), new ArrayList<>(parentColumns.values()));
        }
    }
}
