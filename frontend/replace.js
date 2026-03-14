const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'login.html');
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/@media \(max-width: 768px\)/g, '@media (max-width: 1024px)');
content = content.replace(/ class="md:/g, ' class="lg:');
content = content.replace(/ md:/g, ' lg:');
content = content.replace(/hidden md:block/g, 'hidden lg:block');

fs.writeFileSync(file, content);
console.log('Replacement complete');
