const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;

const dbConfig = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hevo',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

const pool = mysql.createPool(dbConfig);

app.use(express.json());
app.use(express.static(__dirname));

function isValidDateTime(value) {
    const date = new Date(value);
    return !Number.isNaN(date.getTime());
}

async function ensureReservationTable() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS karsina_varaukset (
            karsina_id INT PRIMARY KEY,
            hevonen_nimi VARCHAR(255) NOT NULL,
            valmentaja_nimi VARCHAR(255) NOT NULL,
            saapumisaika DATETIME NOT NULL,
            lahtoaika DATETIME NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB
    `);

    await pool.query(`
        UPDATE karsinat k
        LEFT JOIN karsina_varaukset kv ON kv.karsina_id = k.id
        SET k.varattu = CASE WHEN kv.karsina_id IS NULL THEN 0 ELSE 1 END
    `);
}

app.get('/api/health', async (_req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ ok: true });
    } catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});

app.get('/api/data', async (_req, res) => {
    try {
        const [horseRows] = await pool.query('SELECT nimi FROM hevoset ORDER BY nimi');
        const [trainerRows] = await pool.query('SELECT nimi FROM valmentajat ORDER BY nimi');
        const [stableRows] = await pool.query('SELECT id, varattu FROM karsinat ORDER BY id');
        const [reservationRows] = await pool.query(`
            SELECT karsina_id, hevonen_nimi, valmentaja_nimi, saapumisaika, lahtoaika
            FROM karsina_varaukset
        `);

        const reservations = {};
        for (const reservation of reservationRows) {
            reservations[reservation.karsina_id] = {
                horseName: reservation.hevonen_nimi,
                trainer: reservation.valmentaja_nimi,
                arrivalTime: reservation.saapumisaika,
                departureTime: reservation.lahtoaika
            };
        }

        res.json({
            horses: horseRows.map((row) => row.nimi),
            trainers: trainerRows.map((row) => row.nimi),
            stables: stableRows,
            reservations
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/reservations/:stableId', async (req, res) => {
    const stableId = Number(req.params.stableId);
    const { horseName, trainer, arrivalTime, departureTime } = req.body;

    if (!Number.isInteger(stableId) || stableId <= 0) {
        return res.status(400).json({ error: 'Virheellinen karsina ID.' });
    }

    if (!horseName || !trainer || !arrivalTime || !departureTime) {
        return res.status(400).json({ error: 'Kaikki kentat ovat pakollisia.' });
    }

    if (!isValidDateTime(arrivalTime) || !isValidDateTime(departureTime)) {
        return res.status(400).json({ error: 'Virheellinen paivamaara tai kellonaika.' });
    }

    if (new Date(arrivalTime) >= new Date(departureTime)) {
        return res.status(400).json({ error: 'Saapumisajan tulee olla ennen lahtoaikaa.' });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [stableRows] = await connection.query('SELECT id FROM karsinat WHERE id = ?', [stableId]);
        if (stableRows.length === 0) {
            // Auto-create missing stable row so UI can reserve any configured box number.
            await connection.query('INSERT INTO karsinat (id, varattu) VALUES (?, 0)', [stableId]);
        }

        const [horseRows] = await connection.query('SELECT nimi FROM hevoset WHERE nimi = ? LIMIT 1', [horseName]);
        if (horseRows.length === 0) {
            await connection.query('INSERT INTO hevoset (nimi) VALUES (?)', [horseName]);
        }

        const [trainerRows] = await connection.query('SELECT nimi FROM valmentajat WHERE nimi = ? LIMIT 1', [trainer]);
        if (trainerRows.length === 0) {
            await connection.query('INSERT INTO valmentajat (nimi) VALUES (?)', [trainer]);
        }

        await connection.query(
            `
            INSERT INTO karsina_varaukset (karsina_id, hevonen_nimi, valmentaja_nimi, saapumisaika, lahtoaika)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                hevonen_nimi = VALUES(hevonen_nimi),
                valmentaja_nimi = VALUES(valmentaja_nimi),
                saapumisaika = VALUES(saapumisaika),
                lahtoaika = VALUES(lahtoaika)
            `,
            [stableId, horseName, trainer, arrivalTime, departureTime]
        );

        await connection.query('UPDATE karsinat SET varattu = 1 WHERE id = ?', [stableId]);

        await connection.commit();
        return res.json({ ok: true });
    } catch (error) {
        await connection.rollback();
        return res.status(500).json({ error: error.message });
    } finally {
        connection.release();
    }
});

app.delete('/api/reservations/:stableId', async (req, res) => {
    const stableId = Number(req.params.stableId);

    if (!Number.isInteger(stableId) || stableId <= 0) {
        return res.status(400).json({ error: 'Virheellinen karsina ID.' });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        await connection.query('DELETE FROM karsina_varaukset WHERE karsina_id = ?', [stableId]);
        await connection.query('UPDATE karsinat SET varattu = 0 WHERE id = ?', [stableId]);
        await connection.commit();
        return res.json({ ok: true });
    } catch (error) {
        await connection.rollback();
        return res.status(500).json({ error: error.message });
    } finally {
        connection.release();
    }
});

app.delete('/api/reservations', async (_req, res) => {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        await connection.query('DELETE FROM karsina_varaukset');
        await connection.query('UPDATE karsinat SET varattu = 0');
        await connection.commit();
        return res.json({ ok: true });
    } catch (error) {
        await connection.rollback();
        return res.status(500).json({ error: error.message });
    } finally {
        connection.release();
    }
});

ensureReservationTable()
    .then(() => {
        app.listen(port, () => {
            console.log(`Server running at http://localhost:${port}`);
        });
    })
    .catch((error) => {
        console.error('Database initialization failed:', error.message);
        process.exit(1);
    });
