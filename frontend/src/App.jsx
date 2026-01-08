import React, { useState, useRef } from 'react';
import { Camera, Phone, CheckCircle, XCircle, Video, Loader, UserPlus, FileVideoCamera } from 'lucide-react';

const API_BASE_URL = 'http://localhost:8000/api';


export default function PrisonerAuthApp() {
  const [step, setStep] = useState(1); // 1: face capture, 2: phone registration (if needed)
  const [phoneNumber, setPhoneNumber] = useState('');
  const [prisonerId, setPrisonerId] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [capturedImageBlob, setCapturedImageBlob] = useState(null);
  const [useCamera, setUseCamera] = useState(false);
  const [requiresRegistration, setRequiresRegistration] = useState(false);
  
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);

  const showMessage = (text, type) => {
    setMessage(text);
    setMessageType(type);
    setTimeout(() => setMessage(''), 5000);
  };

  const startCamera = async () => {
    setLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        } 
      });
      
      // if (videoRef.current) {
      //   videoRef.current.srcObject = stream;
      //   streamRef.current = stream;
      //   setUseCamera(true);
        
      //   // Wait for video to be ready and play
      //   videoRef.current.onloadedmetadata = async () => {
      //     try {
      //       await videoRef.current.play();
      //       setLoading(false);
      //     } catch (err) {
      //       console.error('Play error:', err);
      //       showMessage('Failed to start video. Please try again.', 'error');
      //       setLoading(false);
      //       setUseCamera(false);
      //     }
      //   };
      // } else {
      //   setLoading(false);
      // }
      streamRef.current = stream;
      setUseCamera(true);

      requestAnimationFrame(async () => {
        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;

        try {
          await video.play();
          setLoading(false);
        } catch (err) {
          console.error(err);
          showMessage("Unable to start camera preview", "error");
          stopCamera();
          setLoading(false);
        }
      });
    } catch (error) {
      console.error('Camera error:', error);
      setLoading(false);
      setUseCamera(false);
      if (error.name === 'NotAllowedError') {
        showMessage('Camera permission denied. Please allow camera access and try again.', 'error');
      } else if (error.name === 'NotFoundError') {
        showMessage('No camera found. Please use file upload instead.', 'error');
      } else {
        showMessage('Camera access failed. Please use file upload instead.', 'error');
      }
    }
  };

  const startCameraTwo = async () => {
    setLoading(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
      });

      streamRef.current = stream;
      setUseCamera(true);

      requestAnimationFrame(async () => {
        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;

        try {
          await video.play();
          setLoading(false);
        } catch (err) {
          console.error(err);
          showMessage("Unable to start camera preview", "error");
          stopCamera();
          setLoading(false);
        }
      });
    } catch (err) {
      console.error(err);
      setLoading(false);
      setUseCamera(false);
      showMessage("Camera access failed", "error");
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setUseCamera(false);
  };

  const captureImage = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
      // Set canvas size to match video
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      
      // Flip horizontally for mirror effect
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      // Reset transformation
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      
      // Create preview URL
      const imageUrl = canvas.toDataURL('image/jpeg', 0.95);
      setCapturedImage(imageUrl);
      
      // Create blob for upload
      canvas.toBlob((blob) => {
        if (blob) {
          setCapturedImageBlob(blob);
          stopCamera();
          showMessage('Photo captured successfully!', 'success');
        } else {
          showMessage('Failed to capture image. Please try again.', 'error');
        }
      }, 'image/jpeg', 0.95);
    } else {
      showMessage('Camera not ready. Please wait a moment and try again.', 'error');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setCapturedImageBlob(file);
      // Create preview URL
      const reader = new FileReader();
      reader.onload = (e) => {
        setCapturedImage(e.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFaceVerification = async () => {
    if (!capturedImageBlob) {
      showMessage('Please capture or upload an image first.', 'error');
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('face_image', capturedImageBlob, 'face.jpg');

      const response = await fetch(`${API_BASE_URL}/verify-face-only`, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (response.ok && data.success && !data.requires_registration) {
        // User recognized - Login successful
        setAuthenticated(true);
        setPrisonerId(data.prisoner_id);
        setPhoneNumber(data.phone_number);
        showMessage(data.message, 'success');
      } else if (data.requires_registration) {
        // New user - Need phone number
        setRequiresRegistration(true);
        setStep(2);
        showMessage(data.message, 'info');
      } else {
        showMessage(data.message || data.detail || 'Verification failed', 'error');
        setCapturedImage(null);
        setCapturedImageBlob(null);
      }
    } catch (error) {
      showMessage('Verification failed. Please try again.', 'error');
      console.error('Verification error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRegistration = async () => {
    if (!phoneNumber) {
      showMessage('Please enter your phone number', 'error');
      return;
    }

    if (!capturedImageBlob) {
      showMessage('Please capture your face image again', 'error');
      setStep(1);
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('phone_number', phoneNumber);
      formData.append('face_image', capturedImageBlob, 'face.jpg');

      const response = await fetch(`${API_BASE_URL}/register-with-phone`, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setAuthenticated(true);
        setPrisonerId(data.prisoner_id);
        showMessage(data.message, 'success');
      } else {
        showMessage(data.message || data.detail || 'Registration failed', 'error');
      }
    } catch (error) {
      showMessage('Registration failed. Please try again.', 'error');
      console.error('Registration error:', error);
    } finally {
      setLoading(false);
    }
  };

  const resetApp = () => {
    setStep(1);
    setPhoneNumber('');
    setPrisonerId('');
    setAuthenticated(false);
    setCapturedImage(null);
    setCapturedImageBlob(null);
    setMessage('');
    setRequiresRegistration(false);
    stopCamera();
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && phoneNumber) {
      handleRegistration();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-500 rounded-full mb-4">
            <Video className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">
            Prisoner Video Call System
          </h1>
          <p className="text-blue-200">Face Recognition Login</p>
        </div>

        {message && (
          <div className={`mb-4 p-4 rounded-lg flex items-start gap-3 ${
            messageType === 'success' ? 'bg-green-500/20 border border-green-500/50' :
            messageType === 'error' ? 'bg-red-500/20 border border-red-500/50' :
            'bg-blue-500/20 border border-blue-500/50'
          }`}>
            {messageType === 'success' ? (
              <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
            ) : messageType === 'error' ? (
              <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            ) : (
              <UserPlus className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
            )}
            <p className="text-sm text-white">{message}</p>
          </div>
        )}

        <div className="bg-white/10 backdrop-blur-lg rounded-2xl shadow-2xl p-8 border border-white/20">
          {!authenticated ? (
            <>
              {step === 1 && (
                <div>
                  <h2 className="text-2xl font-bold text-white mb-4 text-center">
                    Verify Your Face
                  </h2>
                  <p className="text-blue-200 text-sm text-center mb-6">
                    Capture or upload your face to login
                  </p>

                  {!capturedImage ? (
                    <div className="space-y-4">
                      {useCamera ? (
                        <div className="space-y-4">
                          <div className="relative bg-black rounded-lg overflow-hidden">
                            <video
                              ref={videoRef}
                              autoPlay
                              playsInline
                              muted
                              className="w-full h-auto"
                              style={{ transform: 'scaleX(-1)', minHeight: '320px', maxHeight: '480px' }}
                            />
                            {loading && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                                <Loader className="w-8 h-8 text-white animate-spin" />
                              </div>
                            )}
                            
                            {/* Camera overlay guide */}
                            <div className="absolute inset-0 pointer-events-none">
                              <div className="absolute inset-0 flex items-center justify-center">
                                <div className="w-48 h-64 border-4 border-white/50 rounded-full"></div>
                              </div>
                              <div className="absolute bottom-4 left-0 right-0 text-center">
                                <p className="text-white text-sm bg-black/50 inline-block px-4 py-2 rounded-full">
                                  Position your face in the circle
                                </p>
                              </div>
                            </div>
                          </div>
                          
                          <canvas ref={canvasRef} className="hidden" />
                          
                          <div className="flex gap-3">
                            <button
                              onClick={captureImage}
                              disabled={loading}
                              className="flex-1 py-4 bg-green-500 hover:bg-green-600 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg"
                            >
                              <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center">
                                <div className="w-10 h-10 rounded-full border-4 border-green-500"></div>
                              </div>
                              <span>Capture Photo</span>
                            </button>
                            <button
                              onClick={stopCamera}
                              className="px-6 py-4 bg-red-500/20 hover:bg-red-500/30 border border-red-500 text-red-200 font-semibold rounded-lg transition-colors"
                            >
                              <XCircle className="w-6 h-6" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={startCamera}
                            disabled={loading}
                            className="w-full py-3 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            {loading ? (
                              <>
                                <Loader className="w-5 h-5 animate-spin" />
                                Starting Camera...
                              </>
                            ) : (
                              <>
                                <Camera className="w-5 h-5" />
                                Use Camera
                              </>
                            )}
                          </button>
                          <div className="text-center text-blue-200 text-sm">or</div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleFileUpload}
                            className="hidden"
                          />
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full py-3 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <FileVideoCamera className="w-5 h-5" />
                            Upload Photo
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="bg-white/5 rounded-lg p-4">
                        <img 
                          src={capturedImage} 
                          alt="Captured face" 
                          className="w-full rounded-lg"
                        />
                      </div>
                      <button
                        onClick={handleFaceVerification}
                        disabled={loading}
                        className="w-full py-3 bg-green-500 hover:bg-green-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                      >
                        {loading ? (
                          <>
                            <Loader className="w-5 h-5 animate-spin" />
                            Verifying...
                          </>
                        ) : (
                          'Login / Register'
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setCapturedImage(null);
                          setCapturedImageBlob(null);
                        }}
                        className="w-full py-2 bg-gray-600 hover:bg-gray-700 text-white font-semibold rounded-lg transition-colors"
                      >
                        Retake
                      </button>
                    </div>
                  )}
                </div>
              )}

              {step === 2 && requiresRegistration && (
                <div>
                  <div className="text-center mb-6">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-purple-500 rounded-full mb-4">
                      <UserPlus className="w-8 h-8 text-white" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">
                      Register Your Account
                    </h2>
                    <p className="text-blue-200 text-sm">
                      Face captured! Please enter your phone number
                    </p>
                  </div>

                  {capturedImage && (
                    <div className="mb-6">
                      <img 
                        src={capturedImage} 
                        alt="Your face" 
                        className="w-32 h-32 rounded-full mx-auto object-cover border-4 border-blue-500"
                      />
                    </div>
                  )}

                  <div className="mb-6">
                    <label className="block text-blue-200 text-sm font-medium mb-2">
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-blue-300" />
                      <input
                        type="tel"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        onKeyPress={handleKeyPress}
                        className="w-full pl-12 pr-4 py-3 bg-white/10 border border-white/30 rounded-lg text-white placeholder-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Enter your phone number"
                        required
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleRegistration}
                    disabled={loading || !phoneNumber}
                    className="w-full py-3 bg-purple-500 hover:bg-purple-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader className="w-5 h-5 animate-spin" />
                        Registering...
                      </>
                    ) : (
                      'Complete Registration'
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setStep(1);
                      setRequiresRegistration(false);
                      setCapturedImage(null);
                      setCapturedImageBlob(null);
                    }}
                    className="w-full mt-4 py-2 text-blue-300 hover:text-blue-200 text-sm"
                  >
                    ← Back to Face Capture
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-green-500 rounded-full mb-6">
                <CheckCircle className="w-12 h-12 text-white" />
              </div>
              <h2 className="text-3xl font-bold text-white mb-4">
                Authentication Successful!
              </h2>
              <p className="text-blue-200 mb-2">Welcome</p>
              <p className="text-2xl font-bold text-blue-400 mb-2">
                {prisonerId}
              </p>
              <p className="text-sm text-blue-300 mb-8">
                {phoneNumber}
              </p>
              <button
                className="w-full py-3 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors mb-3"
              >
                Start Video Call
              </button>
              <button
                onClick={resetApp}
                className="w-full py-2 text-blue-300 hover:text-blue-200 text-sm"
              >
                Logout
              </button>
            </div>
          )}
        </div>

        <div className="text-center mt-6 text-blue-300 text-sm">
          <p>Secure Face Recognition System</p>
        </div>
      </div>
    </div>
  );
}