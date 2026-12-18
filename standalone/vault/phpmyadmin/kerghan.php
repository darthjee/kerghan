<?php
// Included by the phpMyAdmin image's config.inc.php, after it defines the servers.
// Refuses the MySQL root account for every server; users log in as `kerghan`.
// `root` stays available through the mysql command line inside the container.
foreach (array_keys($cfg['Servers']) as $i) {
    $cfg['Servers'][$i]['AllowRoot'] = false;
}
