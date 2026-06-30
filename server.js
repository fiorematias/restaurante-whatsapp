require('dotenv').config();
const express = require('express');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const { Pool } = require('pg');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// 1. CONEXIÓN A LA BASE DE DATOS (PostgreSQL)
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false } // Requerido para Render
});

// Crear tablas iniciales si no existen (Neutro y Autoejecutable)
const inicializarBaseDeDatos = async () => {
    try {
        // Tabla de Productos
        await pool.query(`
            CREATE TABLE IF NOT EXISTS productos (
                id BIGINT PRIMARY KEY,
                nombre VARCHAR(255) NOT NULL,
                precio DECIMAL(10,2) NOT NULL,
                descripcion TEXT,
                categoria VARCHAR(100) DEFAULT 'Menu',
                foto TEXT
            );
        `);
        // Tabla de Pedidos (Para contador e historial)
        await pool.query(`
            CREATE TABLE IF NOT EXISTS pedidos (
                id SERIAL PRIMARY KEY,
                fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                total DECIMAL(10,2) NOT NULL,
                estado VARCHAR(50) DEFAULT 'Pendiente'
            );
        `);
        console.log("Base de datos e infraestructura listas.");
    } catch (err) {
        console.error("Error al inicializar Base de Datos:", err);
    }
};
inicializarBaseDeDatos();

// 2. CONFIGURACIÓN DE CLOUDINARY (Fotos en la nube)
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'restaurante_app',
        allowed_formats: ['jpg', 'png', 'jpeg'],
        transformation: [{ width: 500, height: 500, crop: 'limit' }] // Optimiza tamaño
    },
});
const upload = multer({ storage: storage });

// ==========================================
// 3. RUTAS DEL PANEL DE CONTROL (PRODUCTOS)
// ==========================================

// Obtener todos los productos
app.get('/api/productos', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM productos ORDER BY id DESC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Agregar un Producto
app.post('/api/productos', upload.single('fotoProducto'), async (req, res) => {
    try {
        const { nombre, precio, descripcion, categoria } = req.body;
        const id = Date.now();
        const fotoUrl = req.file ? req.file.path : 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c';

        await pool.query(
            'INSERT INTO productos (id, nombre, precio, descripcion, categoria, foto) VALUES ($1, $2, $3, $4, $5, $6)',
            [id, nombre, parseFloat(precio), descripcion, categoria || "Menu", fotoUrl]
        );
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Editar un Producto
app.put('/api/productos/:id', upload.single('fotoProducto'), async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre, precio, descripcion, categoria } = req.body;
        
        let query = 'UPDATE productos SET nombre=$1, precio=$2, descripcion=$3, categoria=$4';
        let params = [nombre, parseFloat(precio), descripcion, categoria];

        if (req.file) {
            query += ', foto=$5 WHERE id=$6';
            params.push(req.file.path, id);
        } else {
            query += ' WHERE id=$5';
            params.push(id);
        }

        await pool.query(query, params);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Eliminar un Producto
app.delete('/api/productos/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('DELETE FROM productos WHERE id = $1', [id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 4. RUTAS DE CONTROL DE CAJA Y TURNOS
// ==========================================

// Registrar una nueva venta/pedido desde la App o WhatsApp
app.post('/api/pedidos', async (req, res) => {
    try {
        const { total } = req.body;
        await pool.query('INSERT INTO pedidos (total) VALUES ($1)', [parseFloat(total)]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Obtener estadísticas del Turno Actual
app.get('/api/turno/reporte', async (req, res) => {
    try {
        const contadorRes = await pool.query("SELECT COUNT(*) FROM pedidos WHERE estado = 'Pendiente' OR estado = 'Completado'");
        const totalRes = await pool.query("SELECT SUM(total) FROM pedidos WHERE estado = 'Pendiente' OR estado = 'Completado'");
        
        res.json({
            cantidadPedidos: parseInt(contadorRes.rows[0].count) || 0,
            totalCaja: parseFloat(totalRes.rows[0].sum) || 0.00
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Cierre de Turno / Reiniciar Caja (Archiva las ventas cambiándoles el estado)
app.post('/api/turno/cierre', async (req, res) => {
    try {
        await pool.query("UPDATE pedidos SET estado = 'Archivado' WHERE estado = 'Pendiente' OR estado = 'Completado'");
        res.json({ success: true, message: "Turno cerrado y caja puesta en $0" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// INICIAR SERVIDOR
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor neutro corriendo de nivel profesional en el puerto ${PORT}`);
});
