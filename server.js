const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

if (!fs.existsSync('./uploads')) fs.mkdirSync('./uploads');

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage: storage });

const DATA_FILE = './data.json';
if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({
        perfil: { 
            nombre: "Mi Resto Gourmet", 
            foto: "https://images.unsplash.com/photo-1514933651103-005eec06c04b?q=80&w=200", 
            portada: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?q=80&w=1000",
            whatsapp: "5491123866888",
            cvu: "",
            alias: "",
            instagram: "",
            facebook: ""
        },
        mediosPago: ["Efectivo", "Mercado Pago", "Transferencia Bancaria"],
        productos: []
    }, null, 2));
}

app.get('/api/datos', (req, res) => {
    res.json(JSON.parse(fs.readFileSync(DATA_FILE)));
});

app.post('/api/perfil', upload.fields([{ name: 'fotoPerfil', maxCount: 1 }, { name: 'fotoPortada', maxCount: 1 }]), (req, res) => {
    const data = JSON.parse(fs.readFileSync(DATA_FILE));
    data.perfil.nombre = req.body.nombre || data.perfil.nombre;
    data.perfil.whatsapp = req.body.whatsapp || data.perfil.whatsapp;
    data.perfil.cvu = req.body.cvu !== undefined ? req.body.cvu : data.perfil.cvu;
    data.perfil.alias = req.body.alias !== undefined ? req.body.alias : data.perfil.alias;
    data.perfil.instagram = req.body.instagram !== undefined ? req.body.instagram : data.perfil.instagram;
    data.perfil.facebook = req.body.facebook !== undefined ? req.body.facebook : data.perfil.facebook;
    
    if (req.body.mediosPago) {
        data.mediosPago = req.body.mediosPago.split(',').map(m => m.trim());
    }
    
    if (req.files['fotoPerfil']) data.perfil.foto = `/uploads/${req.files['fotoPerfil'][0].filename}`;
    if (req.files['fotoPortada']) data.perfil.portada = `/uploads/${req.files['fotoPortada'][0].filename}`;
    
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
    res.json({ success: true });
});

// Agregar un Producto con CATEGORÍA
app.post('/api/productos', upload.single('fotoProducto'), (req, res) => {
    const data = JSON.parse(fs.readFileSync(DATA_FILE));
    const nuevo = {
        id: Date.now(),
        nombre: req.body.nombre,
        precio: parseFloat(req.body.precio),
        descripcion: req.body.descripcion,
        categoria: req.body.categoria || "Menu",
        foto: req.file ? `/uploads/${req.file.filename}` : 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=500'
    };
    data.productos.push(nuevo);
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
    res.json({ success: true });
});

// Editar un Producto con CATEGORÍA
app.put('/api/productos/:id', upload.single('fotoProducto'), (req, res) => {
    const data = JSON.parse(fs.readFileSync(DATA_FILE));
    const index = data.productos.findIndex(p => p.id === parseInt(req.params.id));
    
    if (index !== -1) {
        data.productos[index].nombre = req.body.nombre || data.productos[index].nombre;
        data.productos[index].precio = parseFloat(req.body.precio) || data.productos[index].precio;
        data.productos[index].descripcion = req.body.descripcion !== undefined ? req.body.descripcion : data.productos[index].descripcion;
        data.productos[index].categoria = req.body.categoria || data.productos[index].categoria;
        if (req.file) {
            data.productos[index].foto = `/uploads/${req.file.filename}`;
        }
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        res.json({ success: true });
    } else {
        res.status(404).json({ error: "Producto no encontrado" });
    }
});

app.delete('/api/productos/:id', (req, res) => {
    const data = JSON.parse(fs.readFileSync(DATA_FILE));
    data.productos = data.productos.filter(p => p.id !== parseInt(req.params.id));
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
    res.json({ success: true });
});

app.listen(PORT, () => console.log(`Servidor de Categorías corriendo en http://localhost:${PORT}`));
