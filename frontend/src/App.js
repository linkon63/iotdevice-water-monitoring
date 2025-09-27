import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { AlertCircle, Wifi, WifiOff, Droplets, Filter, Settings, Power, Thermometer, Bell, MoreVertical } from 'lucide-react';
import '@/App.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Main Dashboard Component
const Dashboard = () => {
  const [devices, setDevices] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDevices = async () => {
    try {
      const response = await axios.get(`${API}/devices`);
      setDevices(response.data);
    } catch (error) {
      console.error('Error fetching devices:', error);
    }
  };

  const fetchNotifications = async () => {
    try {
      const response = await axios.get(`${API}/notifications`);
      setNotifications(response.data);
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const handleSwitchChange = async (deviceId, switchType, value) => {
    try {
      const params = new URLSearchParams();
      if (switchType === 'mode') {
        params.append('md', value ? 1 : 0);
      } else if (switchType === 'pump') {
        params.append('sw', value ? 1 : 0);
      }
      
      await axios.post(`${API}/device/${deviceId}/switch?${params.toString()}`);
      // Refresh devices after switch change
      fetchDevices();
    } catch (error) {
      console.error('Error updating switch:', error);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      await Promise.all([fetchDevices(), fetchNotifications()]);
      setLoading(false);
    };
    
    fetchData();
    
    // Set up polling every 2 seconds
    const interval = setInterval(() => {
      fetchDevices();
      fetchNotifications();
    }, 2000);
    
    return () => clearInterval(interval);
  }, []);

  const getStatusColor = (status) => {
    if (status.includes('full') || status.includes('On') || status.includes('Auto')) {
      return 'bg-emerald-500';
    } else if (status.includes('low') || status.includes('Off') || status.includes('Manual')) {
      return 'bg-orange-500';
    }
    return 'bg-slate-500';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading ESP32 devices...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-4xl font-bold text-slate-900">ESP32 IoT Control Center</h1>
          <p className="text-slate-600">Real-time monitoring and control for your ESP32 devices</p>
        </div>

        {/* Devices Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {devices.map((device) => (
            <Card key={device.device_id} className="hover:shadow-lg transition-shadow duration-300 border-0 shadow-md">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold">ESP32-{device.device_id}</CardTitle>
                  <Badge 
                    variant={device.is_online ? "default" : "secondary"}
                    className={`${device.is_online ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-red-500 hover:bg-red-600'} text-white`}
                  >
                    {device.is_online ? <Wifi className="w-3 h-3 mr-1" /> : <WifiOff className="w-3 h-3 mr-1" />}
                    {device.is_online ? 'Online' : 'Offline'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Tank Status */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center space-x-2">
                    <Droplets className="w-4 h-4 text-blue-600" />
                    <div className="flex-1">
                      <p className="text-xs text-slate-500">Raw Water</p>
                      <Badge className={`${getStatusColor(device.rw_status)} text-white text-xs px-2 py-1`}>
                        {device.rw_status.replace('RW ', '')}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Filter className="w-4 h-4 text-indigo-600" />
                    <div className="flex-1">
                      <p className="text-xs text-slate-500">Filter</p>
                      <Badge className={`${getStatusColor(device.fl_status)} text-white text-xs px-2 py-1`}>
                        {device.fl_status.replace('Filter ', '')}
                      </Badge>
                    </div>
                  </div>
                </div>

                {/* Temperature */}
                {device.temperature !== null && (
                  <div className="flex items-center space-x-2 bg-slate-50 rounded-lg p-3">
                    <Thermometer className="w-4 h-4 text-orange-600" />
                    <span className="text-sm font-medium">{device.temperature}°C</span>
                  </div>
                )}

                {/* Controls */}
                <div className="space-y-3 pt-2 border-t">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Settings className="w-4 h-4 text-slate-600" />
                      <span className="text-sm font-medium">Mode</span>
                      <Badge className={`${getStatusColor(device.mode)} text-white text-xs`}>
                        {device.mode.replace('Mode = ', '')}
                      </Badge>
                    </div>
                    <Switch 
                      checked={device.md === 1}
                      onCheckedChange={(value) => handleSwitchChange(device.device_id, 'mode', value)}
                      className="data-[state=checked]:bg-emerald-500"
                      data-testid={`mode-switch-${device.device_id}`}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Power className="w-4 h-4 text-slate-600" />
                      <span className="text-sm font-medium">Pump</span>
                      <Badge className={`${getStatusColor(device.pump_status)} text-white text-xs`}>
                        {device.pump_status.replace('Pump ', '')}
                      </Badge>
                    </div>
                    <Switch 
                      checked={device.sw === 1}
                      onCheckedChange={(value) => handleSwitchChange(device.device_id, 'pump', value)}
                      className="data-[state=checked]:bg-blue-500"
                      data-testid={`pump-switch-${device.device_id}`}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Notifications Panel */}
        <Card className="border-0 shadow-md">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Bell className="w-5 h-5 text-orange-600" />
              <span>Recent Notifications</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-64">
              {notifications.length > 0 ? (
                <div className="space-y-2">
                  {notifications.slice(0, 10).map((notification, index) => (
                    <div key={notification.id || index} className="flex items-start space-x-3 p-3 bg-slate-50 rounded-lg">
                      <AlertCircle className="w-4 h-4 text-orange-500 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-900">ESP32-{notification.device_id}</p>
                        <p className="text-sm text-slate-600">{notification.message}</p>
                        <p className="text-xs text-slate-400 mt-1">
                          {new Date(notification.timestamp).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-slate-500 py-8">No notifications yet</p>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

// Mobile Device View
const MobileDeviceView = () => {
  const [deviceId, setDeviceId] = useState('');
  const [device, setDevice] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [showDeviceDialog, setShowDeviceDialog] = useState(false);
  const [inputDeviceId, setInputDeviceId] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Check localStorage for saved device ID
    const savedDeviceId = localStorage.getItem('esp32_device_id');
    if (savedDeviceId) {
      setDeviceId(savedDeviceId);
      setInputDeviceId(savedDeviceId);
    } else {
      setShowDeviceDialog(true);
    }
  }, []);

  useEffect(() => {
    if (deviceId) {
      fetchDeviceData();
      const interval = setInterval(fetchDeviceData, 2000);
      return () => clearInterval(interval);
    }
  }, [deviceId]);

  const fetchDeviceData = async () => {
    if (!deviceId) return;
    
    setLoading(true);
    try {
      const [deviceResponse, notificationsResponse] = await Promise.all([
        axios.get(`${API}/device/${deviceId}`),
        axios.get(`${API}/notifications/${deviceId}`)
      ]);
      
      setDevice(deviceResponse.data);
      setNotifications(notificationsResponse.data);
    } catch (error) {
      console.error('Error fetching device data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeviceSubmit = () => {
    if (inputDeviceId.trim()) {
      setDeviceId(inputDeviceId.trim());
      localStorage.setItem('esp32_device_id', inputDeviceId.trim());
      setShowDeviceDialog(false);
    }
  };

  const handleSwitchChange = async (switchType, value) => {
    try {
      const params = new URLSearchParams();
      if (switchType === 'mode') {
        params.append('md', value ? 1 : 0);
      } else if (switchType === 'pump') {
        params.append('sw', value ? 1 : 0);
      }
      
      await axios.post(`${API}/device/${deviceId}/switch?${params.toString()}`);
      fetchDeviceData();
    } catch (error) {
      console.error('Error updating switch:', error);
    }
  };

  const getStatusColor = (status) => {
    if (status && (status.includes('full') || status.includes('On') || status.includes('Auto'))) {
      return 'bg-emerald-500';
    } else if (status && (status.includes('low') || status.includes('Off') || status.includes('Manual'))) {
      return 'bg-orange-500';
    }
    return 'bg-slate-500';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-4">
      {/* Device Selection Dialog */}
      <Dialog open={showDeviceDialog} onOpenChange={setShowDeviceDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enter Device ID</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="Enter ESP32 Device ID"
              value={inputDeviceId}
              onChange={(e) => setInputDeviceId(e.target.value)}
              data-testid="device-id-input"
            />
            <Button onClick={handleDeviceSubmit} className="w-full" data-testid="get-device-btn">
              Get Device
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="max-w-md mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">ESP32 Control</h1>
            {deviceId && <p className="text-slate-600">Device: {deviceId}</p>}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowDeviceDialog(true)}
            data-testid="change-device-btn"
          >
            <MoreVertical className="w-4 h-4" />
          </Button>
        </div>

        {device && (
          <>
            {/* Device Status Card */}
            <Card className="border-0 shadow-md">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>ESP32-{device.device_id}</CardTitle>
                  <Badge 
                    variant={device.is_online ? "default" : "secondary"}
                    className={`${device.is_online ? 'bg-emerald-500' : 'bg-red-500'} text-white`}
                    data-testid="device-status-badge"
                  >
                    {device.is_online ? <Wifi className="w-3 h-3 mr-1" /> : <WifiOff className="w-3 h-3 mr-1" />}
                    {device.is_online ? 'Online' : 'Offline'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Tank Status */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-slate-50 rounded-lg p-3">
                    <div className="flex items-center space-x-2">
                      <Droplets className="w-4 h-4 text-blue-600" />
                      <span className="text-sm font-medium">Raw Water</span>
                    </div>
                    <Badge className={`${getStatusColor(device.rw_status)} text-white`} data-testid="rw-tank-status">
                      {device.rw_status ? device.rw_status.replace('RW ', '') : 'Unknown'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 rounded-lg p-3">
                    <div className="flex items-center space-x-2">
                      <Filter className="w-4 h-4 text-indigo-600" />
                      <span className="text-sm font-medium">Filter</span>
                    </div>
                    <Badge className={`${getStatusColor(device.fl_status)} text-white`} data-testid="filter-tank-status">
                      {device.fl_status ? device.fl_status.replace('Filter ', '') : 'Unknown'}
                    </Badge>
                  </div>
                </div>

                {/* Temperature */}
                {device.temperature !== null && (
                  <div className="flex items-center justify-center bg-gradient-to-r from-orange-50 to-red-50 rounded-lg p-4">
                    <Thermometer className="w-5 h-5 text-orange-600 mr-2" />
                    <span className="text-lg font-semibold text-slate-900" data-testid="temperature-display">
                      {device.temperature}°C
                    </span>
                  </div>
                )}

                {/* Controls */}
                <div className="space-y-4 pt-4 border-t">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Settings className="w-4 h-4 text-slate-600" />
                      <span className="text-sm font-medium">Mode</span>
                      <Badge className={`${getStatusColor(device.mode)} text-white text-xs`}>
                        {device.mode ? device.mode.replace('Mode = ', '') : 'Unknown'}
                      </Badge>
                    </div>
                    <Switch 
                      checked={device.md === 1}
                      onCheckedChange={(value) => handleSwitchChange('mode', value)}
                      className="data-[state=checked]:bg-emerald-500"
                      data-testid="mobile-mode-switch"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Power className="w-4 h-4 text-slate-600" />
                      <span className="text-sm font-medium">Pump</span>
                      <Badge className={`${getStatusColor(device.pump_status)} text-white text-xs`}>
                        {device.pump_status ? device.pump_status.replace('Pump ', '') : 'Unknown'}
                      </Badge>
                    </div>
                    <Switch 
                      checked={device.sw === 1}
                      onCheckedChange={(value) => handleSwitchChange('pump', value)}
                      className="data-[state=checked]:bg-blue-500"
                      data-testid="mobile-pump-switch"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Notifications */}
            <Card className="border-0 shadow-md">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Bell className="w-4 h-4 text-orange-600" />
                  <span className="text-sm">Notifications</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-40">
                  {notifications.length > 0 ? (
                    <div className="space-y-2">
                      {notifications.slice(0, 5).map((notification, index) => (
                        <div key={notification.id || index} className="text-sm bg-slate-50 rounded p-2">
                          <p className="font-medium text-slate-900">{notification.message}</p>
                          <p className="text-xs text-slate-500">
                            {new Date(notification.timestamp).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-center text-slate-500 text-sm py-4">No notifications</p>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </>
        )}

        {loading && (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          </div>
        )}
      </div>
    </div>
  );
};

// Mobile Temperature View
const MobileTemperatureView = () => {
  const [deviceId, setDeviceId] = useState('');
  const [device, setDevice] = useState(null);
  const [showDeviceDialog, setShowDeviceDialog] = useState(false);
  const [inputDeviceId, setInputDeviceId] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Check localStorage for saved temperature device ID
    const savedDeviceId = localStorage.getItem('esp32_temp_device_id');
    if (savedDeviceId) {
      setDeviceId(savedDeviceId);
      setInputDeviceId(savedDeviceId);
    } else {
      setShowDeviceDialog(true);
    }
  }, []);

  useEffect(() => {
    if (deviceId) {
      fetchDeviceData();
      const interval = setInterval(fetchDeviceData, 2000);
      return () => clearInterval(interval);
    }
  }, [deviceId]);

  const fetchDeviceData = async () => {
    if (!deviceId) return;
    
    setLoading(true);
    try {
      const response = await axios.get(`${API}/device/${deviceId}`);
      setDevice(response.data);
    } catch (error) {
      console.error('Error fetching device data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeviceSubmit = () => {
    if (inputDeviceId.trim()) {
      setDeviceId(inputDeviceId.trim());
      localStorage.setItem('esp32_temp_device_id', inputDeviceId.trim());
      setShowDeviceDialog(false);
    }
  };

  const getTemperatureColor = (temp) => {
    if (temp === null || temp === undefined) return 'from-slate-400 to-slate-500';
    if (temp < 20) return 'from-blue-400 to-cyan-500';
    if (temp < 30) return 'from-green-400 to-emerald-500';
    if (temp < 40) return 'from-yellow-400 to-orange-500';
    return 'from-red-400 to-pink-500';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-4">
      {/* Device Selection Dialog */}
      <Dialog open={showDeviceDialog} onOpenChange={setShowDeviceDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enter Device ID</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="Enter ESP32 Device ID"
              value={inputDeviceId}
              onChange={(e) => setInputDeviceId(e.target.value)}
              data-testid="temp-device-id-input"
            />
            <Button onClick={handleDeviceSubmit} className="w-full" data-testid="get-temp-device-btn">
              Get Device
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="max-w-md mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Temperature Monitor</h1>
            {deviceId && <p className="text-slate-600">Device: {deviceId}</p>}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowDeviceDialog(true)}
            data-testid="change-temp-device-btn"
          >
            <MoreVertical className="w-4 h-4" />
          </Button>
        </div>

        {device && (
          <Card className="border-0 shadow-md">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>ESP32-{device.device_id}</CardTitle>
                <Badge 
                  variant={device.is_online ? "default" : "secondary"}
                  className={`${device.is_online ? 'bg-emerald-500' : 'bg-red-500'} text-white`}
                  data-testid="temp-device-status"
                >
                  {device.is_online ? <Wifi className="w-3 h-3 mr-1" /> : <WifiOff className="w-3 h-3 mr-1" />}
                  {device.is_online ? 'Online' : 'Offline'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className={`bg-gradient-to-br ${getTemperatureColor(device.temperature)} rounded-xl p-8 text-center text-white shadow-lg`}>
                <Thermometer className="w-12 h-12 mx-auto mb-4 opacity-90" />
                <div className="space-y-2">
                  <p className="text-sm opacity-90">Current Temperature</p>
                  <p className="text-4xl font-bold" data-testid="main-temperature-display">
                    {device.temperature !== null ? `${device.temperature}°C` : 'No Data'}
                  </p>
                  <p className="text-sm opacity-75">
                    {device.last_seen ? `Updated: ${new Date(device.last_seen).toLocaleTimeString()}` : 'Never updated'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {loading && (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          </div>
        )}
      </div>
    </div>
  );
};

// Main App Component with Routing
function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<AppContent />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryParams = new URLSearchParams(location.search);
  
  const isMobileView = queryParams.get('mobile') === 'true';
  const isTempView = queryParams.get('mobile2') === 'true';
  
  // Preserve URL parameters in browser history
  React.useEffect(() => {
    if (isMobileView || isTempView) {
      // Store current URL in session storage for preservation
      sessionStorage.setItem('esp32_current_url', location.pathname + location.search);
    }
  }, [location, isMobileView, isTempView]);
  
  if (isTempView) {
    return <MobileTemperatureView />;
  } else if (isMobileView) {
    return <MobileDeviceView />;
  } else {
    return <Dashboard />;
  }
}

export default App;