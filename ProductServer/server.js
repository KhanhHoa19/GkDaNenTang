const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
// Cho phép truy cập thư mục ảnh từ trình duyệt/app
app.use('/uploads', express.static('uploads'));

// 1. KẾT NỐI MONGODB (Dùng chuỗi Legacy để tránh lỗi DNS)
const mongoURI = "mongodb://admin:1234@ac-we2mui2-shard-00-00.qge9epo.mongodb.net:27017,ac-we2mui2-shard-00-01.qge9epo.mongodb.net:27017,ac-we2mui2-shard-00-02.qge9epo.mongodb.net:27017/?ssl=true&replicaSet=atlas-rjwbo3-shard-0&authSource=admin&appName=ProductMangement";
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// 1. SCHEMA NGƯỜI DÙNG
const User = mongoose.model('User', new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }
}));

// 2. API ĐĂNG KÝ (Để bạn tạo tài khoản trước)
app.post('/api/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({ username, password: hashedPassword });
    await newUser.save();
    res.status(201).json({ message: "Đã tạo tài khoản thành công" });
  } catch (err) {
    res.status(500).json({ error: "Tên đăng nhập đã tồn tại" });
  }
});

// 3. API ĐĂNG NHẬP
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username });

  if (user && await bcrypt.compare(password, user.password)) {
    // Tạo token (có hiệu lực trong 1 ngày)
    const token = jwt.sign({ id: user._id }, 'BI_MAT_QUAN_TRONG', { expiresIn: '1d' });
    res.json({ message: "Đăng nhập thành công", token, username: user.username });
  } else {
    res.status(401).json({ error: "Sai tên đăng nhập hoặc mật khẩu" });
  }
});
mongoose.connect(mongoURI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => console.error("❌ Lỗi kết nối DB:", err));

// 2. SCHEMA SẢN PHẨM
const Product = mongoose.model('Product', new mongoose.Schema({
  idsanpham: String,
  tensp: String,
  loaisp: String,
  gia: Number,
  hinhanh: String
}));

// 3. CẤU HÌNH LƯU ẢNH (Multer)
const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

// 4. CÁC API (ENDPOINT)

// API: Lấy danh sách sản phẩm
app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Thêm sản phẩm mới
app.post('/api/products', upload.single('image'), async (req, res) => {
  try {
    const host = req.get('host');
    const { idsanpham, tensp, loaisp, gia } = req.body;
    
    const newProduct = new Product({
      idsanpham,
      tensp,
      loaisp,
      gia: Number(gia), // Ép kiểu số để tránh lỗi dữ liệu
      hinhanh: req.file ? `http://${host}/uploads/${req.file.filename}` : ""
    });

    await newProduct.save();
    console.log("➕ Đã thêm sản phẩm:", tensp);
    res.status(201).json(newProduct);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: Cập nhật sản phẩm (Đã gộp và tối ưu)
app.put('/api/products/:id', upload.single('image'), async (req, res) => {
  try {
    const { tensp, loaisp, gia } = req.body;
    let updateData = { 
      tensp, 
      loaisp, 
      gia: Number(gia) 
    };

    // Nếu có upload ảnh mới thì cập nhật link, không thì bỏ qua để giữ ảnh cũ
    if (req.file) {
      const host = req.get('host');
      updateData.hinhanh = `http://${host}/uploads/${req.file.filename}`;
    }

    const updatedProduct = await Product.findByIdAndUpdate(
      req.params.id, 
      updateData, 
      { new: true } 
    );

    if (!updatedProduct) {
      return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
    }

    console.log("✅ Đã cập nhật sản phẩm:", updatedProduct.tensp);
    res.json(updatedProduct);
  } catch (err) {
    console.error("❌ Lỗi khi sửa:", err);
    res.status(500).json({ error: err.message });
  }
});

// API: Xóa sản phẩm
app.delete('/api/products/:id', async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    console.log("🗑️ Đã xóa sản phẩm ID:", req.params.id);
    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. CHẠY SERVER
app.listen(3000, () => {
  console.log("🚀 Server đang chạy tại cổng 3000");
  console.log("👉 API URL: http://localhost:3000/api/products");
});