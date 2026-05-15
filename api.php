<?php
header("Content-Type: application/json");

define('OWM_API_KEY', '30fce5439984d35810aabaf5c9c4c8ae');
define('OWM_BASE',    'https://api.openweathermap.org/data/2.5/');

// ===== Database Connection (PDO) =====
$host    = "localhost";
$db      = "weather";
$user    = "root";
$pass    = "";
$charset = "utf8mb4";

$dsn     = "mysql:host=$host;dbname=$db;charset=$charset";
$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database connection failed"]);
    exit;
}

// ===== Input Sanitization =====
function sanitizeCity($raw) {
    return trim(strip_tags($raw ?? ''));
}

// ===== cURL Helper =====
function curlGet($url) {
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL,            $url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT,        15);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, false);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_USERAGENT,      'WeatherDashboard/1.0');
    $response = curl_exec($ch);
    curl_close($ch);
    return $response;
}

$action = $_GET['action'] ?? '';

// ===== Weather Proxy =====
if ($action === 'weather') {
    $city = sanitizeCity($_GET['city'] ?? '');
    if (empty($city) || strlen($city) > 100) {
        http_response_code(400);
        echo json_encode(["error" => "Invalid city name"]);
        exit;
    }
    $url  = OWM_BASE . 'weather?q=' . urlencode($city) . '&appid=' . OWM_API_KEY . '&units=metric';
    $json = curlGet($url);
    if ($json === false) {
        http_response_code(502);
        echo json_encode(["error" => "Could not reach weather service"]);
        exit;
    }
    echo $json;
    exit;
}

// ===== Forecast Proxy =====
if ($action === 'forecast') {
    $city = sanitizeCity($_GET['city'] ?? '');
    if (empty($city) || strlen($city) > 100) {
        http_response_code(400);
        echo json_encode(["error" => "Invalid city name"]);
        exit;
    }
    $url  = OWM_BASE . 'forecast?q=' . urlencode($city) . '&appid=' . OWM_API_KEY . '&units=metric';
    $json = curlGet($url);
    if ($json === false) {
        http_response_code(502);
        echo json_encode(["error" => "Could not reach weather service"]);
        exit;
    }
    echo $json;
    exit;
}

// ===== Save City =====
if ($action === 'save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $city = sanitizeCity($_POST['city'] ?? '');
    $city = htmlspecialchars($city, ENT_QUOTES, 'UTF-8');

    if (empty($city) || strlen($city) > 100) {
        http_response_code(400);
        echo json_encode(["error" => "Invalid city name"]);
        exit;
    }

    $stmt = $pdo->prepare("INSERT IGNORE INTO cities (name) VALUES (?)");
    $stmt->execute([$city]);

    $stmt2 = $pdo->prepare("INSERT INTO search_history (name) VALUES (?)");
    $stmt2->execute([$city]);

    echo json_encode(["status" => "saved"]);
    exit;
}

// ===== Get Saved Cities =====
if ($action === 'getSaved') {
    $stmt = $pdo->prepare("SELECT id, name FROM cities ORDER BY name ASC");
    $stmt->execute();
    echo json_encode($stmt->fetchAll());
    exit;
}

// ===== Get Search History =====
if ($action === 'getHistory') {
    $stmt = $pdo->prepare("SELECT id, name, searched_at FROM search_history ORDER BY searched_at DESC LIMIT 50");
    $stmt->execute();
    echo json_encode($stmt->fetchAll());
    exit;
}

http_response_code(400);
echo json_encode(["error" => "Unknown action"]);
?>