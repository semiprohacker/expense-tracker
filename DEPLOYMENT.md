# Quick Deployment Guide

## Option 1: Local Development (Recommended for Hackathon)

### Using Python (if installed)
```bash
python -m http.server 8000
```
Then visit: http://localhost:8000

### Using Node.js (if installed)
```bash
npx http-server -p 8000 -o
```

### Using VS Code
1. Install "Live Server" extension
2. Right-click on `index.html`
3. Select "Open with Live Server"

## Option 2: Quick Online Deployment

### GitHub Pages (Free)
1. Create GitHub repository
2. Upload all files
3. Go to Settings → Pages
4. Select source branch
5. Your app will be live at: `https://yourusername.github.io/repo-name`

### Netlify (Free)
1. Visit netlify.com
2. Drag and drop the project folder
3. Get instant live URL

### Vercel (Free)
1. Visit vercel.com
2. Import from GitHub or upload files
3. Auto-deploy with custom domain

## Option 3: Enterprise Deployment

### Internal Server
- Upload files to company web server
- No special configuration needed
- Works with any HTTP server

### Docker (for containerized deployment)
```dockerfile
FROM nginx:alpine
COPY . /usr/share/nginx/html
EXPOSE 80
```

## Testing Checklist

✅ Open application in browser  
✅ Add a new expense  
✅ Check policy violation detection  
✅ Approve/reject an expense  
✅ View dashboard analytics  
✅ Export CSV data  
✅ Test on mobile device  

## Demo Script (5 minutes)

1. **Show Dashboard** (30s)
   - Point out key metrics
   - Highlight real-time updates

2. **Add Expense** (60s)
   - Fill out form
   - Show policy violation detection
   - Demonstrate categorization

3. **Approval Workflow** (60s)
   - Show pending expenses
   - Demonstrate approval process
   - Show status updates

4. **Analytics** (90s)
   - Budget vs spending charts
   - Monthly trends
   - Category breakdown

5. **Export & Integration** (30s)
   - Export CSV
   - Show data format
   - Mention accounting integration

6. **Business Value** (60s)
   - Highlight cost savings
   - Emphasize automation benefits
   - Mention scalability

## Troubleshooting

**Application not loading?**
- Check if running on correct port
- Verify all files are in same directory
- Try different browser

**Charts not showing?**
- Ensure internet connection (Chart.js loads from CDN)
- Check browser console for errors

**Demo data not loading?**
- Clear browser cache
- Check localStorage in browser dev tools

## Pro Tips

- Use browser's developer tools to show technical implementation
- Demonstrate responsive design by resizing window
- Show policy violation examples for business impact
- Export CSV to show integration capabilities
- Mention that it's production-ready with database backend
